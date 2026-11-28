const mongoose = require('mongoose');

// Course chat. The legacy 24-hour TTL is gone: history is now retained.
const messageSchema = new mongoose.Schema(
  {
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    senderName: { type: String, required: true },
    senderRole: { type: String, enum: ['student', 'instructor', 'admin'], required: true },
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    channel: { type: String, enum: ['community', 'personal'], required: true },
    text: { type: String, required: true, maxlength: 2000 },
  },
  { timestamps: true }
);

messageSchema.index({ course: 1, channel: 1, createdAt: -1 });

module.exports = mongoose.model('Message', messageSchema);
