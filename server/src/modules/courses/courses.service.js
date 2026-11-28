const Course = require('../../models/Course');
const Enrollment = require('../../models/Enrollment');
const QuizAttempt = require('../../models/QuizAttempt');
const ApiError = require('../../utils/ApiError');

const same = (a, b) => String(a) === String(b);

async function getCourseOr404(id, select) {
  const course = await Course.findById(id).select(select || '');
  if (!course) throw ApiError.notFound('Course not found');
  return course;
}

const canManage = (user, course) => user.role === 'admin' || same(course.instructor, user._id);

async function getManagedCourse(req, select) {
  const course = await getCourseOr404(req.params.id, select);
  if (!canManage(req.user, course)) throw ApiError.forbidden('You do not manage this course');
  return course;
}

// Returns the learner's active enrollment or throws. Blocked learners are rejected.
async function requireEnrollment(courseId, userId) {
  const e = await Enrollment.findOne({ course: courseId, student: userId });
  if (!e) throw ApiError.forbidden('Enroll in this course to access its content');
  if (e.status === 'blocked') throw ApiError.forbidden('Your access to this course was suspended by the instructor');
  return e;
}

// Progress = (completed lessons + distinct passed quizzes) / (lessons + quizzes)
async function recomputeProgress(enrollment, course) {
  const lessonIds = new Set(course.sessions.map((s) => String(s._id)));
  const doneLessons = enrollment.completedSessions.filter((s) => lessonIds.has(String(s))).length;
  const passedQuizIds = await QuizAttempt.distinct('quizId', { course: course._id, student: enrollment.student, passed: true });
  const quizIds = new Set(course.quizzes.map((q) => String(q._id)));
  const passed = passedQuizIds.filter((q) => quizIds.has(String(q))).length;
  const total = lessonIds.size + quizIds.size;
  enrollment.progressPct = total ? Math.round(((doneLessons + passed) / total) * 100) : 0;
  enrollment.lastActivityAt = new Date();
  if (enrollment.progressPct === 100 && enrollment.status === 'active') {
    enrollment.status = 'completed';
    enrollment.completedAt = new Date();
  }
  await enrollment.save();
  return enrollment;
}

const letterGrade = (pct) => (pct >= 90 ? 'A' : pct >= 80 ? 'B' : pct >= 70 ? 'C' : pct >= 60 ? 'D' : 'F');

// Never leaks answers to learners.
const learnerQuiz = (q) => ({
  _id: q._id,
  title: q.title,
  timeLimitMin: q.timeLimitMin,
  passPercent: q.passPercent,
  maxAttempts: q.maxAttempts,
  questions: q.questions.map((x) => ({ _id: x._id, question: x.question, options: x.options })),
});

module.exports = { same, getCourseOr404, canManage, getManagedCourse, requireEnrollment, recomputeProgress, letterGrade, learnerQuiz };
