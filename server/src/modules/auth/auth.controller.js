const config = require('../../config/env');
const bcrypt = require('bcrypt');
const User = require('../../models/User');
const OtpToken = require('../../models/OtpToken');
const otpService = require('../../services/otp.service');
const mail = require('../../services/mail.service');
const { setSessionCookie, clearSessionCookie } = require('../../services/token.service');
const audit = require('../../services/audit.service');
const totp = require('../../utils/totp');
const QRCode = require('qrcode');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');

const BCRYPT_ROUNDS = 12;
// Used to keep response time similar whether or not an account exists.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

const sessionResponse = (user, message) => ({
  status: true,
  message,
  userType: user.role, // kept for the legacy client
  data: { user },
});

exports.register = asyncHandler(async (req, res) => {
  const { username, email, firstName, lastName, password, dob, userType } = req.body;
  const [emailTaken, nameTaken] = await Promise.all([User.exists({ email }), User.exists({ username })]);
  if (emailTaken) throw ApiError.conflict('Email already registered');
  if (nameTaken) throw ApiError.conflict('Username already taken');

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const otp = await otpService.issue(email, 'register', { username, email, firstName, lastName, passwordHash, dob, role: userType });
  const mailResult = await mail.sendOtp(email, otp, 'register');
  if (!mailResult.ok && !config.isTest) {
    await OtpToken.deleteOne({ email, purpose: 'register' });
    throw new ApiError(502, 'Could not send verification email. Please check mail configuration and try again.');
  }
  res.status(201).json({ status: true, message: 'Verification code sent. Check your email.', emailSent: mailResult.ok });
});

exports.verifyOtp = asyncHandler(async (req, res) => {
  const { email, otp } = req.body;
  const payload = await otpService.verify(email, 'register', otp);
  const user = await User.create({ ...payload, lastLoginAt: new Date() });
  setSessionCookie(res, user);
  audit.record({ user }, 'auth.register', 'User', user._id);
  res.status(201).json(sessionResponse(user, 'Account verified'));
});

exports.resendOtp = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const pending = await OtpToken.findOne({ email, purpose: 'register' });
  if (!pending) throw ApiError.badRequest('No pending registration for this email');
  const otp = await otpService.issue(email, 'register');
  const mailResult = await mail.sendOtp(email, otp, 'register');
  if (!mailResult.ok && !config.isTest) {
    throw new ApiError(502, 'Could not send verification email. Please check mail configuration and try again.');
  }
  res.json({ status: true, message: 'A new code was sent', emailSent: mailResult.ok });
});

exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+passwordHash +tokenVersion +twoFactor.secretEnc +twoFactor.lastStep');
  const ok = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !ok) throw ApiError.unauthorized('Invalid email or password');
  if (user.isBlocked) throw ApiError.forbidden('Your account has been blocked. Contact support.');

  if (user.twoFactor?.enabled) {
    // Password was correct: ask the client for the authenticator code instead of issuing a session.
    if (!req.body.code) return res.json({ status: true, requires2fa: true, message: 'Enter the 6-digit code from your authenticator app' });
    const step = totp.verifyTotp(totp.decrypt(user.twoFactor.secretEnc), req.body.code, { minStep: user.twoFactor.lastStep || 0 });
    if (step < 0) throw ApiError.unauthorized('Invalid or expired authenticator code');
    user.twoFactor.lastStep = step; // a code can only be used once
  }

  user.lastLoginAt = new Date();
  await user.save();
  setSessionCookie(res, user);
  audit.record({ user, ip: req.ip }, 'auth.login', 'User', user._id);
  res.json(sessionResponse(user, 'Login successful'));
});

exports.logout = (_req, res) => {
  clearSessionCookie(res);
  res.json({ status: true, message: 'Logged out' });
};

exports.me = (req, res) => res.json({ status: true, data: { user: req.user }, user: { ...req.user.toJSON(), id: req.user._id, role: req.user.role } });

// Always answers the same way so the endpoint cannot be used to discover registered emails.
exports.forgot = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email });
  let emailSent = true;
  if (user && !user.isBlocked) {
    const otp = await otpService.issue(email, 'reset');
    emailSent = (await mail.sendOtp(email, otp, 'reset')).ok;
  }
  res.json({ status: true, message: 'If that email is registered, a reset code has been sent.', emailSent });
});

exports.resetPassword = asyncHandler(async (req, res) => {
  const { email, otp, password } = req.body;
  await otpService.verify(email, 'reset', otp);
  const user = await User.findOne({ email }).select('+tokenVersion');
  if (!user) throw ApiError.badRequest('Invalid reset request');
  user.passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  user.tokenVersion += 1; // signs the user out of every existing session
  await user.save();
  audit.record({ user }, 'auth.password_reset', 'User', user._id);
  res.json({ status: true, message: 'Password updated. Please sign in.' });
});

exports.changePassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+passwordHash +tokenVersion');
  if (!(await bcrypt.compare(req.body.currentPassword, user.passwordHash))) throw ApiError.badRequest('Current password is incorrect');
  user.passwordHash = await bcrypt.hash(req.body.newPassword, BCRYPT_ROUNDS);
  user.tokenVersion += 1;
  await user.save();
  setSessionCookie(res, user); // keep this device signed in
  audit.record(req, 'auth.password_change', 'User', user._id);
  res.json({ status: true, message: 'Password changed. Other devices were signed out.' });
});

/* ---------------- two-factor authentication (TOTP) ---------------- */
exports.twoFactorSetup = asyncHandler(async (req, res) => {
  if (req.user.twoFactor?.enabled) throw ApiError.badRequest('Two-factor authentication is already enabled');
  const secret = totp.generateSecret();
  const user = await User.findById(req.user._id);
  user.twoFactor = { enabled: false, secretEnc: totp.encrypt(secret), lastStep: 0 };
  await user.save();
  const url = totp.otpauthUrl({ secret, account: user.email });
  res.json({ status: true, data: { secret, otpauthUrl: url, qr: await QRCode.toDataURL(url, { margin: 1, width: 220 }) } });
});

exports.twoFactorEnable = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+twoFactor.secretEnc +twoFactor.lastStep');
  if (!user.twoFactor?.secretEnc) throw ApiError.badRequest('Start the setup first');
  const step = totp.verifyTotp(totp.decrypt(user.twoFactor.secretEnc), req.body.code);
  if (step < 0) throw ApiError.badRequest('That code is not correct. Check the time on your phone and try again.');
  user.twoFactor.enabled = true; user.twoFactor.lastStep = step;
  await user.save();
  audit.record(req, 'auth.2fa_enable', 'User', user._id);
  res.json({ status: true, message: 'Two-factor authentication is on', data: { user } });
});

exports.twoFactorDisable = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+passwordHash +tokenVersion +twoFactor.secretEnc');
  if (!user.twoFactor?.enabled) throw ApiError.badRequest('Two-factor authentication is not enabled');
  if (!(await bcrypt.compare(req.body.password, user.passwordHash))) throw ApiError.badRequest('Password is incorrect');
  if (totp.verifyTotp(totp.decrypt(user.twoFactor.secretEnc), req.body.code) < 0) throw ApiError.badRequest('Invalid authenticator code');
  user.twoFactor = { enabled: false };
  await user.save();
  audit.record(req, 'auth.2fa_disable', 'User', user._id);
  res.json({ status: true, message: 'Two-factor authentication is off', data: { user } });
});
