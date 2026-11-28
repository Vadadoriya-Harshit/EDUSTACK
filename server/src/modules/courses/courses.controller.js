const Course = require('../../models/Course');
const Enrollment = require('../../models/Enrollment');
const QuizAttempt = require('../../models/QuizAttempt');
const Submission = require('../../models/Submission');
const Message = require('../../models/Message');
const svc = require('./courses.service');
const audit = require('../../services/audit.service');
const gamification = require('../../services/gamification.service');
const storage = require('../../services/storage.service');
const { notify } = require('../../services/notification.service');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { parsePage, pageResult, escapeRegex } = require('../../utils/pagination');

const ok = (res, data, extra = {}) => res.json({ status: true, data, ...extra });

// instructorDoc is dropped entirely: aggregate() ignores schema-level `select: false`,
// so leaving it would expose the instructor's password hash, email and date of birth.
const summaryProject = {
  syllabus: 0, sessions: 0, liveSessions: 0, quizzes: 0, assignments: 0, instructorDoc: 0,
};

/* ---------- catalog ---------- */

exports.list = asyncHandler(async (req, res) => {
  const p = parsePage(req.query, { sortable: ['createdAt', 'price', 'enrollmentCount', 'name', 'ratingAvg'], defaultLimit: 12, maxLimit: 50 });
  const match = { status: 'published' };
  if (req.query.category) match.category = req.query.category;
  if (req.query.level) match.level = req.query.level;
  if (req.query.isFree !== undefined) match.isFree = req.query.isFree === true || req.query.isFree === 'true';
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    match.$or = [{ name: rx }, { description: rx }, { category: rx }];
  }
  const sortKey = p.sort.replace('-', '');
  const sortStage = { [sortKey]: p.sort.startsWith('-') ? -1 : 1, _id: 1 };

  const [rows, total] = await Promise.all([
    Course.aggregate([
      { $match: match },
      { $sort: sortStage },
      { $skip: p.skip },
      { $limit: p.limit },
      { $lookup: { from: 'users', localField: 'instructor', foreignField: '_id', as: 'instructorDoc' } },
      { $addFields: {
          lessonCount: { $size: '$sessions' }, quizCount: { $size: '$quizzes' },
          instructor: { $let: { vars: { i: { $first: '$instructorDoc' } }, in: { _id: '$$i._id', name: { $concat: ['$$i.firstName', ' ', '$$i.lastName'] } } } },
      } },
      { $project: summaryProject },
    ]),
    Course.countDocuments(match),
  ]);
  ok(res, pageResult(rows, total, p));
});

exports.categories = asyncHandler(async (_req, res) => {
  ok(res, { categories: (await Course.distinct('category', { status: 'published' })).filter(Boolean).sort() });
});

exports.mine = asyncHandler(async (req, res) => {
  const filter = req.user.role === 'admin' ? {} : { instructor: req.user._id };
  const courses = await Course.find(filter).select('-sessions.transcript -quizzes.questions').sort('-createdAt').lean();
  ok(res, { courses });
});

exports.enrolled = asyncHandler(async (req, res) => {
  const enrollments = await Enrollment.find({ student: req.user._id })
    .populate({ path: 'course', select: 'name description category level thumbnailUrl instructor status', populate: { path: 'instructor', select: 'firstName lastName' } })
    .sort('-lastActivityAt').lean();
  ok(res, { enrollments: enrollments.filter((e) => e.course) });
});

exports.get = asyncHandler(async (req, res) => {
  const course = await Course.findById(req.params.id).populate('instructor', 'firstName lastName bio avatarUrl').lean();
  if (!course) throw ApiError.notFound('Course not found');

  const user = req.user;
  const manages = user && (user.role === 'admin' || svc.same(course.instructor?._id, user._id));
  if (course.status !== 'published' && !manages) throw ApiError.notFound('Course not found');

  let enrollment = null;
  if (user && user.role === 'student') enrollment = await Enrollment.findOne({ course: course._id, student: user._id }).lean();
  const hasAccess = manages || (enrollment && enrollment.status !== 'blocked');

  const body = {
    ...course,
    // Visitors see the outline; only enrolled learners/managers get URLs and quiz content.
    sessions: course.sessions.map((s) => (hasAccess ? s : { _id: s._id, name: s.name, category: s.category, durationMin: s.durationMin })),
    quizzes: course.quizzes.map((q) => ({ _id: q._id, title: q.title, questionCount: q.questions.length, timeLimitMin: q.timeLimitMin, passPercent: q.passPercent, maxAttempts: q.maxAttempts })),
    assignments: hasAccess ? course.assignments : course.assignments.map((a) => ({ _id: a._id, title: a.title })),
    liveSessions: hasAccess ? course.liveSessions : [],
  };
  ok(res, { course: body, enrollment, access: { manages: !!manages, enrolled: !!enrollment } });
});

/* ---------- authoring ---------- */

exports.create = asyncHandler(async (req, res) => {
  const course = await Course.create({ ...req.body, instructor: req.user._id });
  audit.record(req, 'course.create', 'Course', course._id, { name: course.name });
  res.status(201).json({ status: true, data: { course } });
});

exports.update = asyncHandler(async (req, res) => {
  const course = await svc.getManagedCourse(req);
  Object.assign(course, req.body);
  await course.save();
  audit.record(req, 'course.update', 'Course', course._id);
  ok(res, { course });
});

exports.setStatus = asyncHandler(async (req, res) => {
  const course = await svc.getManagedCourse(req);
  if (req.body.status === 'published' && (!course.sessions.length && !course.quizzes.length)) {
    throw ApiError.badRequest('Add at least one lesson or quiz before publishing');
  }
  course.status = req.body.status;
  await course.save();
  audit.record(req, `course.${course.status}`, 'Course', course._id);
  ok(res, { course });
});

exports.remove = asyncHandler(async (req, res) => {
  const course = await svc.getManagedCourse(req);
  const files = [course.thumbnailUrl, ...course.sessions.map((x) => x.url), ...course.assignments.flatMap((a) => (a.attachments || []).map((f) => f.url))];
  const subs = await Submission.find({ course: course._id }).select('fileUrl').lean();
  files.push(...subs.map((x) => x.fileUrl));
  await Promise.all([
    Enrollment.deleteMany({ course: course._id }),
    QuizAttempt.deleteMany({ course: course._id }),
    Submission.deleteMany({ course: course._id }),
    Message.deleteMany({ course: course._id }),
    course.deleteOne(),
  ]);
  storage.removeUrls(files.filter(Boolean));
  audit.record(req, 'course.delete', 'Course', course._id, { name: course.name });
  res.json({ status: true, message: 'Course deleted' });
});

exports.addSession = asyncHandler(async (req, res) => {
  const course = await svc.getManagedCourse(req);
  course.sessions.push({ ...req.body, order: course.sessions.length });
  await course.save();
  ok(res, { session: course.sessions[course.sessions.length - 1] });
});

exports.removeSession = asyncHandler(async (req, res) => {
  const course = await svc.getManagedCourse(req);
  const s = course.sessions.id(req.params.sessionId);
  if (!s) throw ApiError.notFound('Lesson not found');
  const fileUrl = s.url;
  s.deleteOne();
  await course.save();
  storage.removeUrls([fileUrl]);
  res.json({ status: true, message: 'Lesson removed' });
});

exports.addQuiz = asyncHandler(async (req, res) => {
  const course = await svc.getManagedCourse(req);
  course.quizzes.push(req.body);
  await course.save();
  ok(res, { quiz: course.quizzes[course.quizzes.length - 1] });
});

exports.updateQuiz = asyncHandler(async (req, res) => {
  const course = await svc.getManagedCourse(req);
  const quiz = course.quizzes.id(req.params.quizId);
  if (!quiz) throw ApiError.notFound('Quiz not found');
  quiz.set(req.body);
  await course.save();
  ok(res, { quiz });
});

exports.removeQuiz = asyncHandler(async (req, res) => {
  const course = await svc.getManagedCourse(req);
  const quiz = course.quizzes.id(req.params.quizId);
  if (!quiz) throw ApiError.notFound('Quiz not found');
  quiz.deleteOne();
  await course.save();
  await QuizAttempt.deleteMany({ course: course._id, quizId: req.params.quizId });
  res.json({ status: true, message: 'Quiz removed' });
});

/* ---------- learning ---------- */

exports.enroll = asyncHandler(async (req, res) => {
  const course = await svc.getCourseOr404(req.params.id);
  if (course.status !== 'published') throw ApiError.badRequest('This course is not open for enrollment');
  if (!course.isFree) throw new ApiError(402, 'Payment required. Use POST /api/payments/checkout/:courseId.');

  let enrollment;
  try {
    enrollment = await Enrollment.create({ course: course._id, student: req.user._id });
  } catch (e) {
    if (e.code === 11000) throw ApiError.conflict('You are already enrolled in this course');
    throw e;
  }
  await Course.updateOne({ _id: course._id }, { $inc: { enrollmentCount: 1 } });
  notify(course.instructor, { type: 'enrollment', title: 'New enrollment', body: `${req.user.fullName} joined ${course.name}`, link: `/instructor/courses/${course._id}` });
  audit.record(req, 'course.enroll', 'Course', course._id);
  res.status(201).json({ status: true, data: { enrollment } });
});

exports.completeSession = asyncHandler(async (req, res) => {
  const course = await svc.getCourseOr404(req.params.id);
  const enrollment = await svc.requireEnrollment(course._id, req.user._id);
  if (!course.sessions.id(req.params.sessionId)) throw ApiError.notFound('Lesson not found');
  const already = enrollment.completedSessions.some((s) => svc.same(s, req.params.sessionId));
  if (!already) enrollment.completedSessions.push(req.params.sessionId);
  await svc.recomputeProgress(enrollment, course);
  const reward = already ? null : await gamification.award(req.user._id, 'lesson');
  ok(res, { enrollment, reward });
});

exports.getQuiz = asyncHandler(async (req, res) => {
  const course = await svc.getCourseOr404(req.params.id);
  const quiz = course.quizzes.id(req.params.quizId);
  if (!quiz) throw ApiError.notFound('Quiz not found');
  if (svc.canManage(req.user, course)) return ok(res, { quiz });

  const enrollment = await svc.requireEnrollment(course._id, req.user._id);
  const attemptsUsed = await QuizAttempt.countDocuments({ course: course._id, quizId: quiz._id, student: req.user._id });
  ok(res, { quiz: svc.learnerQuiz(quiz), attemptsUsed, enrollmentStatus: enrollment.status });
});

exports.submitQuiz = asyncHandler(async (req, res) => {
  const course = await svc.getCourseOr404(req.params.id);
  const quiz = course.quizzes.id(req.params.quizId);
  if (!quiz) throw ApiError.notFound('Quiz not found');
  const enrollment = await svc.requireEnrollment(course._id, req.user._id);

  const { answers, durationSec } = req.body;
  if (answers.length !== quiz.questions.length) throw ApiError.badRequest(`Expected ${quiz.questions.length} answers`);
  const used = await QuizAttempt.countDocuments({ course: course._id, quizId: quiz._id, student: req.user._id });
  const passedBefore = await QuizAttempt.exists({ course: course._id, quizId: quiz._id, student: req.user._id, passed: true });
  if (used >= quiz.maxAttempts) throw ApiError.forbidden(`Attempt limit reached (${quiz.maxAttempts})`);

  // Grading happens only on the server; the client never receives the key beforehand.
  const review = quiz.questions.map((q, i) => ({
    questionId: q._id,
    selected: answers[i],
    correctIndex: q.correctIndex,
    isCorrect: answers[i] === q.correctIndex,
    explanation: q.explanation || '',
  }));
  const correct = review.filter((r) => r.isCorrect).length;
  const percentage = Math.round((correct / quiz.questions.length) * 100);
  const attempt = await QuizAttempt.create({
    course: course._id, quizId: quiz._id, student: req.user._id, answers: answers.map((a) => (a === null ? -1 : a)),
    correct, total: quiz.questions.length, percentage, passed: percentage >= quiz.passPercent, durationSec,
  });

  // Course grade = average of each quiz's best score.
  const best = await QuizAttempt.aggregate([
    { $match: { course: course._id, student: req.user._id } },
    { $group: { _id: '$quizId', best: { $max: '$percentage' } } },
    { $group: { _id: null, avg: { $avg: '$best' } } },
  ]);
  if (best[0]) enrollment.grade = svc.letterGrade(best[0].avg);
  await svc.recomputeProgress(enrollment, course);

  const reward = await gamification.award(req.user._id, 'quiz', { passed: attempt.passed, perfect: percentage === 100, firstPass: !passedBefore });
  ok(res, { attempt, review, attemptsRemaining: quiz.maxAttempts - used - 1, reward });
});

exports.quizAttempts = asyncHandler(async (req, res) => {
  const course = await svc.getCourseOr404(req.params.id);
  const filter = { course: course._id, quizId: req.params.quizId };
  if (!svc.canManage(req.user, course)) filter.student = req.user._id;
  const attempts = await QuizAttempt.find(filter).populate('student', 'firstName lastName email').sort('-submittedAt').lean();
  const avg = attempts.length ? Math.round(attempts.reduce((s, a) => s + a.percentage, 0) / attempts.length) : 0;
  ok(res, { attempts, stats: { count: attempts.length, averagePercent: avg, passRate: attempts.length ? Math.round((attempts.filter((a) => a.passed).length / attempts.length) * 100) : 0 } });
});

/* ---------- instructor roster ---------- */

exports.students = asyncHandler(async (req, res) => {
  const course = await svc.getManagedCourse(req);
  const p = parsePage(req.query, { sortable: ['progressPct', 'lastActivityAt', 'createdAt'], defaultSort: '-lastActivityAt', defaultLimit: 20 });
  const [items, total, quizAvgs] = await Promise.all([
    Enrollment.find({ course: course._id }).populate('student', 'firstName lastName email avatarUrl lastSeenAt').sort(p.sort).skip(p.skip).limit(p.limit).lean(),
    Enrollment.countDocuments({ course: course._id }),
    QuizAttempt.aggregate([{ $match: { course: course._id } }, { $group: { _id: '$student', avg: { $avg: '$percentage' }, attempts: { $sum: 1 } } }]),
  ]);
  const byStudent = new Map(quizAvgs.map((q) => [String(q._id), q]));
  const rows = items.map((e) => ({ ...e, quizAverage: Math.round(byStudent.get(String(e.student?._id))?.avg ?? 0), quizAttempts: byStudent.get(String(e.student?._id))?.attempts ?? 0 }));
  ok(res, pageResult(rows, total, p));
});

exports.setStudentBlocked = asyncHandler(async (req, res) => {
  const course = await svc.getManagedCourse(req);
  const enrollment = await Enrollment.findOne({ course: course._id, student: req.params.studentId });
  if (!enrollment) throw ApiError.notFound('Student is not enrolled');
  enrollment.status = req.body.blocked ? 'blocked' : enrollment.progressPct === 100 ? 'completed' : 'active';
  await enrollment.save();
  audit.record(req, req.body.blocked ? 'course.student_block' : 'course.student_unblock', 'Course', course._id, { student: req.params.studentId });
  notify(enrollment.student, { type: 'system', title: req.body.blocked ? 'Course access suspended' : 'Course access restored', body: course.name });
  ok(res, { enrollment });
});

