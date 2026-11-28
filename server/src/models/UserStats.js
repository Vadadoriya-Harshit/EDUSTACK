const mongoose = require('mongoose');

const userStatsSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    xp: { type: Number, default: 0, index: true },
    streak: { type: Number, default: 0 },
    longestStreak: { type: Number, default: 0 },
    lastActiveDay: String,
    badges: [{ key: String, earnedAt: { type: Date, default: Date.now }, _id: false }],
    counters: {
      lessons: { type: Number, default: 0 }, quizzesPassed: { type: Number, default: 0 }, perfectQuizzes: { type: Number, default: 0 },
      assignments: { type: Number, default: 0 }, reviews: { type: Number, default: 0 }, certificates: { type: Number, default: 0 },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('UserStats', userStatsSchema);
