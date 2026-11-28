const mongoose = require('mongoose');

// Append-only audit trail: who did what, to what, from where.
const activitySchema = new mongoose.Schema({
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  actorRole: String,
  action: { type: String, required: true, index: true },
  entityType: String,
  entityId: String,
  meta: mongoose.Schema.Types.Mixed,
  ip: String,
  createdAt: { type: Date, default: Date.now, index: { expires: 60 * 60 * 24 * 180 } },
});

module.exports = mongoose.model('ActivityLog', activitySchema);
