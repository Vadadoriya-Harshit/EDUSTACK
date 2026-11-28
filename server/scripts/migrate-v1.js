/**
 * One-off migration from the v1 schema (students / instructors / embedded course arrays)
 * to v2 (unified users, enrollments, quiz attempts). Idempotent: safe to re-run.
 * Usage: MONGO_URI=... JWT_SECRET=... node scripts/migrate-v1.js [--dry-run]
 */
require('../src/config/env');
const mongoose = require('mongoose');
const { connectDB } = require('../src/config/db');
const User = require('../src/models/User');
const Course = require('../src/models/Course');
const Enrollment = require('../src/models/Enrollment');
const QuizAttempt = require('../src/models/QuizAttempt');

const dry = process.argv.includes('--dry-run');

(async () => {
  await connectDB();
  const db = mongoose.connection.db;
  const stats = { users: 0, courses: 0, enrollments: 0, attempts: 0, skipped: 0 };

  for (const [coll, role] of [['students', 'student'], ['instructors', 'instructor']]) {
    for (const u of await db.collection(coll).find().toArray()) {
      if (await User.exists({ _id: u._id })) { stats.skipped++; continue; }
      stats.users++;
      if (dry) continue;
      await User.collection.insertOne({
        _id: u._id, username: u.username, email: String(u.email).toLowerCase(), passwordHash: u.password,
        firstName: u.firstName, lastName: u.lastName, dob: u.dob, role, isBlocked: !!u.isBlocked,
        tokenVersion: 0, preferences: { theme: 'system', emailNotifications: true },
        createdAt: u.createdAt || new Date(), updatedAt: new Date(),
      });
    }
  }

  const legacy = await db.collection('courses').find({ code: { $exists: false } }).toArray();
  for (const c of legacy) {
    stats.courses++;
    const quizzes = (c.quizzes || []).map((q) => ({
      _id: q._id, title: q.title || q.name || 'Quiz', timeLimitMin: q.timeLimit || 20,
      questions: (q.questions || []).map((x) => {
        const options = x.options || [];
        const idx = options.findIndex((o) => o === x.correctAnswer);
        return { _id: x._id, question: x.question || x.text, options, correctIndex: Math.max(idx, 0), explanation: x.explanation };
      }).filter((x) => x.options.length >= 2),
    })).filter((q) => q.questions.length);

    if (dry) continue;
    await db.collection('courses').updateOne({ _id: c._id }, {
      $set: {
        code: `CRS-${String(c._id).slice(-6).toUpperCase()}`, name: c.name || c.title, description: c.description,
        status: c.isPublic === false ? 'draft' : 'published', isFree: c.isFree !== false && !(c.price > 0), price: c.price || 0,
        quizzes, enrollmentCount: (c.students || []).length,
        sessions: (c.sessions || c.recordedSessions || []).map((s) => ({ _id: s._id, name: s.name || s.title, url: s.url || s.videoUrl, category: s.category || 'General' })),
      },
      $unset: { students: '', isPublic: '' },
    });

    for (const entry of c.students || []) {
      const studentId = entry.student || entry.studentId || entry._id || entry;
      if (!studentId || !(await User.exists({ _id: studentId }))) continue;
      if (!dry) {
        await Enrollment.updateOne({ course: c._id, student: studentId }, {
          $setOnInsert: { course: c._id, student: studentId, completedSessions: entry.completedSessions || [], status: entry.isBlocked ? 'blocked' : 'active' },
        }, { upsert: true });
      }
      stats.enrollments++;
      for (const qs of entry.quizScores || []) {
        const quiz = quizzes.find((q) => String(q._id) === String(qs.quizId));
        if (!quiz) continue;
        const total = quiz.questions.length;
        const correct = Math.min(Number(qs.score) || 0, total);
        if (!dry) await QuizAttempt.create({ course: c._id, quizId: quiz._id, student: studentId, answers: [], correct, total, percentage: Math.round((correct / total) * 100), passed: correct / total >= 0.5, submittedAt: qs.date || new Date() });
        stats.attempts++;
      }
    }
  }

  console.log(dry ? 'DRY RUN (nothing written):' : 'Migration complete:', stats);
  console.log('Note: legacy "students" and "instructors" collections are left untouched as a backup.');
  await mongoose.connection.close();
})().catch((e) => { console.error(e); process.exit(1); });
