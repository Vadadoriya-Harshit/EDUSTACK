const router = require('express').Router();
const mongoose = require('mongoose');
const Course = require('../../models/Course');
const Enrollment = require('../../models/Enrollment');
const QuizAttempt = require('../../models/QuizAttempt');
const Submission = require('../../models/Submission');
const auth = require('../../middleware/auth');
const insights = require('../../services/insights.service');
const asyncHandler = require('../../utils/asyncHandler');

const ok = (res, data) => res.json({ status: true, data });
const daysAgo = (n) => new Date(Date.now() - n * 864e5);

router.get('/student', auth.student, asyncHandler(async (req, res) => {
  const sid = req.user._id;
  const enrollments = await Enrollment.find({ student: sid }).populate('course', 'name category liveSessions assignments').lean();
  const live = enrollments.flatMap((e) => (e.course?.liveSessions || []).filter((l) => l.status !== 'ended' && new Date(l.scheduledAt) > daysAgo(0.1)).map((l) => ({ ...l, courseId: e.course._id, courseName: e.course.name })));
  const submitted = new Set((await Submission.find({ student: sid }).select('assignmentId').lean()).map((s) => String(s.assignmentId)));
  const due = enrollments.flatMap((e) => (e.course?.assignments || []).filter((a) => a.dueDate && new Date(a.dueDate) > new Date() && !submitted.has(String(a._id))).map((a) => ({ ...a, courseId: e.course._id, courseName: e.course.name })));
  const [attempts, activity] = await Promise.all([
    QuizAttempt.find({ student: sid }).sort('-submittedAt').limit(10).populate('course', 'name').lean(),
    QuizAttempt.aggregate([{ $match: { student: sid, submittedAt: { $gte: daysAgo(30) } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$submittedAt' } }, count: { $sum: 1 } } }]),
  ]);
  const avg = enrollments.length ? Math.round(enrollments.reduce((s, e) => s + e.progressPct, 0) / enrollments.length) : 0;
  ok(res, {
    totals: { enrolled: enrollments.length, completed: enrollments.filter((e) => e.status === 'completed').length, averageProgress: avg, quizAverage: attempts.length ? Math.round(attempts.reduce((s, a) => s + a.percentage, 0) / attempts.length) : 0 },
    upcomingLive: live.sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt)).slice(0, 5),
    dueSoon: due.sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate)).slice(0, 5),
    recentQuizzes: attempts.reverse().map((a) => ({ course: a.course?.name, percentage: a.percentage, passed: a.passed, at: a.submittedAt })),
    activeDays: activity.map((a) => a._id),
    continueLearning: enrollments.filter((e) => e.status === 'active').sort((a, b) => new Date(b.lastActivityAt) - new Date(a.lastActivityAt)).slice(0, 3).map((e) => ({ courseId: e.course?._id, name: e.course?.name, progressPct: e.progressPct })),
  });
}));

router.get('/instructor', auth.instructor, asyncHandler(async (req, res) => {
  const owner = req.user.role === 'admin' ? {} : { instructor: req.user._id };
  const courses = await Course.find(owner).select('name status enrollmentCount category').lean();
  const ids = courses.map((c) => c._id);
  const [trend, quiz, progress, toGrade] = await Promise.all([
    Enrollment.aggregate([{ $match: { course: { $in: ids }, createdAt: { $gte: daysAgo(30) } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    QuizAttempt.aggregate([{ $match: { course: { $in: ids } } }, { $group: { _id: '$course', avg: { $avg: '$percentage' }, attempts: { $sum: 1 } } }]),
    Enrollment.aggregate([{ $match: { course: { $in: ids } } }, { $group: { _id: '$course', avg: { $avg: '$progressPct' }, learners: { $sum: 1 }, completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } } } }]),
    Submission.countDocuments({ course: { $in: ids }, status: 'submitted' }),
  ]);
  const q = new Map(quiz.map((x) => [String(x._id), x]));
  const p = new Map(progress.map((x) => [String(x._id), x]));
  const perCourse = courses.map((c) => ({
    _id: c._id, name: c.name, status: c.status, learners: p.get(String(c._id))?.learners || 0,
    averageProgress: Math.round(p.get(String(c._id))?.avg || 0), completionRate: p.get(String(c._id))?.learners ? Math.round((p.get(String(c._id)).completed / p.get(String(c._id)).learners) * 100) : 0,
    quizAverage: Math.round(q.get(String(c._id))?.avg || 0),
  }));
  const risk = (await Promise.all(courses.filter((c) => c.status === 'published').slice(0, 10).map(async (c) => (await insights.atRiskForCourse(new mongoose.Types.ObjectId(c._id), 5)).filter((r) => r.level !== 'low').map((r) => ({ ...r, courseId: c._id, courseName: c.name }))))).flat().sort((a, b) => b.score - a.score).slice(0, 6);
  ok(res, {
    totals: { courses: courses.length, learners: perCourse.reduce((s, c) => s + c.learners, 0), pendingGrading: toGrade, averageProgress: perCourse.length ? Math.round(perCourse.reduce((s, c) => s + c.averageProgress, 0) / perCourse.length) : 0 },
    enrollmentTrend: trend.map((t) => ({ date: t._id, count: t.count })),
    perCourse,
    atRisk: risk,
  });
}));

/* ---- calendar: live classes + assignment deadlines (JSON for the UI, .ics for calendar apps) ---- */
const { buildIcs } = require('../../utils/ics');
async function calendarEvents(user) {
  const horizon = new Date(Date.now() + 90 * 864e5);
  const since = new Date(Date.now() - 2 * 864e5);
  let courses;
  if (user.role === 'student') {
    const ids = await Enrollment.find({ student: user._id, status: { $ne: 'blocked' } }).distinct('course');
    courses = await Course.find({ _id: { $in: ids } }).select('name liveSessions assignments').lean();
  } else {
    courses = await Course.find(user.role === 'admin' ? {} : { instructor: user._id }).select('name liveSessions assignments').lean();
  }
  const ev = [];
  courses.forEach((c) => {
    (c.liveSessions || []).forEach((l) => { if (l.status !== 'ended' && new Date(l.scheduledAt) >= since && new Date(l.scheduledAt) <= horizon) ev.push({ uid: `live-${l._id}`, kind: 'live', title: `Live: ${l.title}`, course: c.name, courseId: c._id, start: l.scheduledAt, end: new Date(new Date(l.scheduledAt).getTime() + 60 * 60 * 1000) }); });
    (c.assignments || []).forEach((a) => { if (a.dueDate && new Date(a.dueDate) >= since && new Date(a.dueDate) <= horizon) ev.push({ uid: `due-${a._id}`, kind: 'deadline', title: `Due: ${a.title}`, course: c.name, courseId: c._id, start: a.dueDate, end: new Date(new Date(a.dueDate).getTime() + 30 * 60 * 1000) }); });
  });
  return ev.sort((a, b) => new Date(a.start) - new Date(b.start));
}
router.get('/calendar', auth.anyUser, asyncHandler(async (req, res) => ok(res, { events: await calendarEvents(req.user) })));
router.get('/calendar.ics', auth.anyUser, asyncHandler(async (req, res) => {
  const events = (await calendarEvents(req.user)).map((e) => ({ ...e, description: e.course }));
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="edustack.ics"');
  res.send(buildIcs(events, 'EduStack'));
}));

module.exports = router;
