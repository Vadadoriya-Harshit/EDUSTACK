const mongoose = require('mongoose');

// Short-lived, hashed one-time codes for registration and password reset.
// `payload` carries the pending registration data so no half-created users exist.
const otpSchema = new mongoose.Schema({
  email: { type: String, required: true, lowercase: true, index: true },
  purpose: { type: String, enum: ['register', 'reset'], required: true },
  otpHash: { type: String, required: true },
  payload: { type: mongoose.Schema.Types.Mixed },
  verifyAttempts: { type: Number, default: 0 },
  sendCount: { type: Number, default: 1 },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  createdAt: { type: Date, default: Date.now },
});

otpSchema.index({ email: 1, purpose: 1 }, { unique: true });

module.exports = mongoose.model('OtpToken', otpSchema);
