const mongoose = require('mongoose');

const enrollmentSchema = new mongoose.Schema(
  {
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: ['active', 'completed', 'blocked'], default: 'active' },
    completedSessions: [{ type: mongoose.Schema.Types.ObjectId }],
    attendance: [
      {
        liveSessionId: { type: mongoose.Schema.Types.ObjectId },
        present: { type: Boolean, default: true },
        markedAt: { type: Date, default: Date.now },
      },
    ],
    progressPct: { type: Number, default: 0, min: 0, max: 100 },
    grade: { type: String, default: 'N/A' },
    paymentId: String,
    lastActivityAt: { type: Date, default: Date.now },
    completedAt: Date,
  },
  { timestamps: true }
);

enrollmentSchema.index({ course: 1, student: 1 }, { unique: true });
enrollmentSchema.index({ student: 1, status: 1 });

module.exports = mongoose.model('Enrollment', enrollmentSchema);
