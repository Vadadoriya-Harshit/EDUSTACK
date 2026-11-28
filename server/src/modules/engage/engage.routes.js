// Reviews & ratings, instructor announcements and course insights. Mounted under /api/courses.
const router = require('express').Router();
const Joi = require('joi');
const Course = require('../../models/Course');
const Enrollment = require('../../models/Enrollment');
const QuizAttempt = require('../../models/QuizAttempt');
const Review = require('../../models/Review');
const Announcement = require('../../models/Announcement');
const User = require('../../models/User');
const auth = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const svc = require('../courses/courses.service');
const gamification = require('../../services/gamification.service');
const mail = require('../../services/mail.service');
const audit = require('../../services/audit.service');
const { notify, notifyMany } = require('../../services/notification.service');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const { parsePage, pageResult } = require('../../utils/pagination');

const id = Joi.string().hex().length(24);
const params = (...n) => validate(Joi.object(Object.fromEntries(n.map((k) => [k, id.required()]))).unknown(true), 'params');
const ok = (res, data) => res.json({ status: true, data });

/* ---------------- reviews ---------------- */
async function recomputeRating(courseId) {
  const [r] = await Review.aggregate([{ $match: { course: courseId } }, { $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } }]);
  await Course.updateOne({ _id: courseId }, { ratingAvg: r ? Math.round(r.avg * 10) / 10 : 0, ratingCount: r ? r.n : 0 });
}

router.get('/:id/reviews', params('id'), auth.optionalAuth, asyncHandler(async (req, res) => {
  const course = await svc.getCourseOr404(req.params.id, 'ratingAvg ratingCount');
  const p = parsePage(req.query, { sortable: ['createdAt', 'rating'], defaultLimit: 10, maxLimit: 50 });
  const [items, total, dist, mine] = await Promise.all([
    Review.find({ course: course._id }).populate('student', 'firstName lastName avatarUrl').sort(p.sort).skip(p.skip).limit(p.limit).lean(),
    Review.countDocuments({ course: course._id }),
    Review.aggregate([{ $match: { course: course._id } }, { $group: { _id: '$rating', n: { $sum: 1 } } }]),
    req.user ? Review.findOne({ course: course._id, student: req.user._id }).lean() : null,
  ]);
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  dist.forEach((d) => { distribution[d._id] = d.n; });
  const shaped = items.map((r) => ({ ...r, student: r.student ? { name: `${r.student.firstName} ${(r.student.lastName || '').slice(0, 1)}.`, avatarUrl: r.student.avatarUrl } : null }));
  ok(res, { ...pageResult(shaped, total, p), summary: { avg: course.ratingAvg, count: course.ratingCount, distribution }, mine });
}));

router.post('/:id/reviews', params('id'), auth.student,
  validate(Joi.object({ rating: Joi.number().integer().min(1).max(5).required(), comment: Joi.string().trim().allow('').max(1000) })),
  asyncHandler(async (req, res) => {
    const course = await svc.getCourseOr404(req.params.id, 'name instructor');
    const e = await svc.requireEnrollment(course._id, req.user._id);
    if (e.progressPct < 10) throw ApiError.badRequest('Complete at least 10% of the course before reviewing it');
    const r = await Review.findOneAndUpdate(
      { course: course._id, student: req.user._id },
      { $set: { rating: req.body.rating, comment: req.body.comment || '' } },
      { upsert: true, new: true, setDefaultsOnInsert: true, includeResultMetadata: true }
    );
    await recomputeRating(course._id);
    let reward = null;
    if (!r.lastErrorObject.updatedExisting) {
      reward = await gamification.award(req.user._id, 'review');
      notify(course.instructor, { type: 'system', title: `New ${req.body.rating}★ review`, body: course.name, link: `/courses/${course._id}` });
    }
    ok(res, { review: r.value, reward });
  }));

router.delete('/:id/reviews/mine', params('id'), auth.student, asyncHandler(async (req, res) => {
  await Review.deleteOne({ course: req.params.id, student: req.user._id });
  await recomputeRating((await svc.getCourseOr404(req.params.id, '_id'))._id);
  res.json({ status: true });
}));

router.patch('/:id/reviews/:rid/reply', params('id', 'rid'), auth.instructor, validate(Joi.object({ text: Joi.string().trim().min(1).max(1000).required() })),
  asyncHandler(async (req, res) => {
    const course = await svc.getManagedCourse(req, '_id instructor');
    const r = await Review.findOneAndUpdate({ _id: req.params.rid, course: course._id }, { reply: { text: req.body.text, at: new Date() } }, { new: true });
    if (!r) throw ApiError.notFound('Review not found');
    notify(r.student, { type: 'system', title: 'The instructor replied to your review', link: `/courses/${course._id}` });
    ok(res, { review: r });
  }));

/* ---------------- announcements ---------------- */
router.post('/:id/announcements', params('id'), auth.instructor,
  validate(Joi.object({ title: Joi.string().trim().min(2).max(140).required(), body: Joi.string().trim().min(2).max(3000).required(), email: Joi.boolean().default(false) })),
  asyncHandler(async (req, res) => {
    const course = await svc.getManagedCourse(req, 'name instructor');
    const a = await Announcement.create({ course: course._id, author: req.user._id, title: req.body.title, body: req.body.body });
    const studentIds = await Enrollment.find({ course: course._id, status: { $ne: 'blocked' } }).distinct('student');
    notifyMany(studentIds, { type: 'system', title: `${course.name}: ${a.title}`, body: a.body.slice(0, 140), link: `/learn/${course._id}` });
    if (req.body.email) {
      // Sent in the background; only to learners who have e-mail notifications enabled.
      setImmediate(async () => {
        try {
          const users = await User.find({ _id: { $in: studentIds }, 'preferences.emailNotifications': { $ne: false } }).select('email').limit(1000).lean();
          for (const u of users) await mail.sendNotificationEmail(u.email, `${course.name}: ${a.title}`, a.body);
        } catch (e) { console.error('[announce-mail]', e.message); }
      });
    }
    audit.record(req, 'course.announce', 'Course', course._id, { recipients: studentIds.length });
    res.status(201).json({ status: true, data: { announcement: a, recipients: studentIds.length } });
  }));

router.get('/:id/announcements', params('id'), auth.anyUser, asyncHandler(async (req, res) => {
  const course = await svc.getCourseOr404(req.params.id, 'instructor');
  if (!svc.canManage(req.user, course)) await svc.requireEnrollment(course._id, req.user._id);
  ok(res, { announcements: await Announcement.find({ course: course._id }).sort('-createdAt').limit(20).populate('author', 'firstName lastName').lean() });
}));

router.delete('/:id/announcements/:aid', params('id', 'aid'), auth.instructor, asyncHandler(async (req, res) => {
  const course = await svc.getManagedCourse(req, '_id instructor');
  await Announcement.deleteOne({ _id: req.params.aid, course: course._id });
  res.json({ status: true });
}));

/* ---------------- instructor insights ---------------- */
router.get('/:id/insights', params('id'), auth.instructor, asyncHandler(async (req, res) => {
  const course = await svc.getManagedCourse(req);
  const enrolled = await Enrollment.countDocuments({ course: course._id });
  const enrollments = await Enrollment.find({ course: course._id }).select('completedSessions status progressPct').lean();
  const lessonDone = new Map();
  enrollments.forEach((e) => e.completedSessions.forEach((s) => lessonDone.set(String(s), (lessonDone.get(String(s)) || 0) + 1)));
  const lessons = course.sessions.map((s) => ({ _id: s._id, name: s.name, completed: lessonDone.get(String(s._id)) || 0, percent: enrolled ? Math.round(((lessonDone.get(String(s._id)) || 0) / enrolled) * 100) : 0 }));

  const attempts = await QuizAttempt.find({ course: course._id }).select('quizId answers percentage passed').limit(5000).lean();
  const quizzes = course.quizzes.map((q) => {
    const mine = attempts.filter((a) => String(a.quizId) === String(q._id));
    const questions = q.questions.map((qq, i) => {
      const answered = mine.filter((a) => a.answers.length > i);
      const right = answered.filter((a) => a.answers[i] === qq.correctIndex).length;
      return { _id: qq._id, question: qq.question, correctRate: answered.length ? Math.round((right / answered.length) * 100) : null };
    });
    return {
      quizId: q._id, title: q.title, attempts: mine.length,
      average: mine.length ? Math.round(mine.reduce((s, a) => s + a.percentage, 0) / mine.length) : 0,
      passRate: mine.length ? Math.round((mine.filter((a) => a.passed).length / mine.length) * 100) : 0,
      questions,
      hardest: [...questions].filter((x) => x.correctRate !== null).sort((a, b) => a.correctRate - b.correctRate).slice(0, 3),
    };
  });
  const completed = enrollments.filter((e) => e.status === 'completed').length;
  ok(res, { enrolled, completionRate: enrolled ? Math.round((completed / enrolled) * 100) : 0, lessons, quizzes });
}));

module.exports = router;
