const mongoose = require('mongoose');

// Append-only XP ledger used for the weekly leaderboard (kept 120 days).
const xpEventSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  xp: { type: Number, required: true },
  type: String,
  createdAt: { type: Date, default: Date.now, index: { expires: 60 * 60 * 24 * 120 } },
});
xpEventSchema.index({ createdAt: -1, user: 1 });

module.exports = mongoose.model('XpEvent', xpEventSchema);
