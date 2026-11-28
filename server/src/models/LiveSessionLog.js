const mongoose = require('mongoose');

// What happened in a live class: who attended, chat, captions (the transcript) and an AI summary.
const logSchema = new mongoose.Schema({
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
  liveId: { type: mongoose.Schema.Types.ObjectId, required: true },
  startedAt: Date,
  endedAt: Date,
  participants: [{ userId: String, name: String, role: String, joinedAt: Date, leftAt: Date, _id: false }],
  chat: [{ name: String, role: String, text: String, at: Date, _id: false }],
  captions: [{ name: String, text: String, at: String, _id: false }],
  stats: { messages: { type: Number, default: 0 }, reactions: { type: Number, default: 0 }, hands: { type: Number, default: 0 } },
  summary: { data: mongoose.Schema.Types.Mixed, generatedAt: Date },
}, { timestamps: true });
logSchema.index({ course: 1, liveId: 1 }, { unique: true });

module.exports = mongoose.model('LiveSessionLog', logSchema);
