const mongoose = require('mongoose');

const ROLES = ['student', 'instructor', 'admin'];

const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, trim: true, minlength: 3, maxlength: 30 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    firstName: { type: String, required: true, trim: true, maxlength: 50 },
    lastName: { type: String, required: true, trim: true, maxlength: 50 },
    dob: { type: Date },
    role: { type: String, enum: ROLES, required: true, default: 'student', index: true },
    isBlocked: { type: Boolean, default: false, index: true },
    avatarUrl: { type: String },
    bio: { type: String, maxlength: 500 },
    // Incremented on password reset / "log out everywhere" to invalidate issued JWTs.
    tokenVersion: { type: Number, default: 0, select: false },
    // Optional TOTP two-factor authentication. The secret is AES-GCM encrypted and never selected by default.
    twoFactor: {
      enabled: { type: Boolean, default: false },
      secretEnc: { type: String, select: false },
      lastStep: { type: Number, default: 0, select: false },
    },
    lastLoginAt: { type: Date },
    lastSeenAt: { type: Date },
    preferences: {
      theme: { type: String, enum: ['light', 'dark', 'system'], default: 'system' },
      palette: { type: String, default: 'aurora', maxlength: 40 },
      customColors: {
        brand: { type: String, maxlength: 7 },
        brand2: { type: String, maxlength: 7 },
        brand3: { type: String, maxlength: 7 },
      },
      emailNotifications: { type: Boolean, default: true },
    },
  },
  { timestamps: true }
);

userSchema.virtual('fullName').get(function fullName() {
  return `${this.firstName} ${this.lastName}`.trim();
});

userSchema.set('toJSON', {
  virtuals: true,
  transform: (_doc, ret) => {
    delete ret.passwordHash;
    delete ret.tokenVersion;
    ret.twoFactor = { enabled: !!(ret.twoFactor && ret.twoFactor.enabled) };
    delete ret.__v;
    delete ret.id;
    return ret;
  },
});

userSchema.index({ firstName: 'text', lastName: 'text', username: 'text', email: 'text' });

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;
