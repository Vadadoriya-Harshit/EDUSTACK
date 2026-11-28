// Deterministic learner analytics: risk scoring and recommendations. Works without any AI key.
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const QuizAttempt = require('../models/QuizAttempt');

const DAY = 864e5;
const clamp = (n, lo = 0, hi = 1) => Math.min(Math.max(n, lo), hi);

// Returns 0..1 plus human-readable reasons so instructors can act on it.
function riskScore({ enrollment, quizAvg, quizAttempts, now = Date.now() }) {
  const idleDays = (now - new Date(enrollment.lastActivityAt || enrollment.createdAt).getTime()) / DAY;
  const ageDays = (now - new Date(enrollment.createdAt).getTime()) / DAY;
  const inactivity = clamp(idleDays / 14);
  const lowScore = quizAttempts ? clamp((70 - quizAvg) / 70) : 0.3;
  const behind = ageDays > 7 ? clamp(1 - enrollment.progressPct / Math.min(100, ageDays * 4)) : 0;
  const score = 0.45 * inactivity + 0.3 * lowScore + 0.25 * behind;
  const reasons = [];
  if (idleDays >= 7) reasons.push(`Inactive for ${Math.floor(idleDays)} days`);
  if (quizAttempts && quizAvg < 50) reasons.push(`Quiz average only ${Math.round(quizAvg)}%`);
  if (behind > 0.5) reasons.push(`Only ${enrollment.progressPct}% progress after ${Math.floor(ageDays)} days`);
  if (!quizAttempts && ageDays > 10) reasons.push('No quiz attempted yet');
  return { score: Math.round(score * 100) / 100, level: score >= 0.65 ? 'high' : score >= 0.4 ? 'medium' : 'low', reasons };
}

async function atRiskForCourse(courseId, limit = 50) {
  const [enrollments, avgs] = await Promise.all([
    Enrollment.find({ course: courseId, status: 'active' }).populate('student', 'firstName lastName email').lean(),
    QuizAttempt.aggregate([{ $match: { course: courseId } }, { $group: { _id: '$student', avg: { $avg: '$percentage' }, n: { $sum: 1 } } }]),
  ]);
  const m = new Map(avgs.map((a) => [String(a._id), a]));
  return enrollments.filter((e) => e.student)
    .map((e) => {
      const q = m.get(String(e.student._id));
      return { student: e.student, progressPct: e.progressPct, quizAverage: Math.round(q?.avg ?? 0), ...riskScore({ enrollment: e, quizAvg: q?.avg ?? 0, quizAttempts: q?.n ?? 0 }) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

const LEVELS = ['beginner', 'intermediate', 'advanced'];

async function recommendFor(user, limit = 6) {
  const enrollments = await Enrollment.find({ student: user._id }).populate('course', 'category level').lean();
  const enrolledIds = enrollments.map((e) => e.course?._id).filter(Boolean);
  const catWeight = {};
  let lvl = 0;
  enrollments.forEach((e) => {
    if (!e.course) return;
    catWeight[e.course.category] = (catWeight[e.course.category] || 0) + 1 + e.progressPct / 100;
    lvl = Math.max(lvl, LEVELS.indexOf(e.course.level));
  });
  const pool = await Course.find({ status: 'published', _id: { $nin: enrolledIds } })
    .select('name description category level price isFree enrollmentCount thumbnailUrl instructor').populate('instructor', 'firstName lastName').lean();
  const totalW = Object.values(catWeight).reduce((a, b) => a + b, 0) || 1;
  return pool.map((c) => {
    const affinity = (catWeight[c.category] || 0) / totalW;
    const levelFit = enrollments.length ? 1 - Math.abs(LEVELS.indexOf(c.level) - Math.min(lvl + 1, 2)) / 2 : c.level === 'beginner' ? 1 : 0.4;
    const popularity = Math.log10(1 + c.enrollmentCount) / 3;
    const score = 3 * affinity + 1.2 * levelFit + popularity;
    const reason = affinity > 0.3 ? `Because you are learning ${c.category}` : enrollments.length ? 'Next step for your level' : 'Popular with new learners';
    return { ...c, score: Math.round(score * 100) / 100, reason };
  }).sort((a, b) => b.score - a.score).slice(0, limit);
}

module.exports = { riskScore, atRiskForCourse, recommendFor };
