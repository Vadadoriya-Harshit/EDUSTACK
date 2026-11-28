const crypto = require('crypto');
const config = require('../config/env');
const OtpToken = require('../models/OtpToken');
const ApiError = require('../utils/ApiError');

const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_VERIFY_ATTEMPTS = 5;
const MAX_SENDS = 5;

const generate = () => String(crypto.randomInt(100000, 1000000));
const hash = (email, otp) => crypto.createHmac('sha256', config.jwt.secret).update(`${email}:${otp}`).digest('hex');

// Creates or refreshes a code for (email, purpose). Returns the plaintext code for emailing.
async function issue(email, purpose, payload) {
  const existing = await OtpToken.findOne({ email, purpose });
  if (existing && existing.sendCount >= MAX_SENDS) {
    throw ApiError.tooMany('Code request limit reached. Please start again in a few minutes.');
  }
  const otp = generate();
  const doc = existing || new OtpToken({ email, purpose, otpHash: 'x', expiresAt: new Date() });
  doc.otpHash = hash(email, otp);
  doc.expiresAt = new Date(Date.now() + OTP_TTL_MS);
  doc.verifyAttempts = 0;
  doc.sendCount = existing ? existing.sendCount + 1 : 1;
  if (payload !== undefined) doc.payload = payload;
  await doc.save();
  return otp;
}

// Verifies and consumes a code. Locks out after too many wrong guesses.
async function verify(email, purpose, otp) {
  const doc = await OtpToken.findOne({ email, purpose });
  if (!doc || doc.expiresAt < new Date()) throw ApiError.badRequest('Code expired or not found. Request a new one.');
  if (doc.verifyAttempts >= MAX_VERIFY_ATTEMPTS) {
    await doc.deleteOne();
    throw ApiError.tooMany('Too many incorrect attempts. Request a new code.');
  }
  const a = Buffer.from(doc.otpHash);
  const b = Buffer.from(hash(email, String(otp)));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    doc.verifyAttempts += 1;
    await doc.save();
    throw ApiError.badRequest('Incorrect code');
  }
  const payload = doc.payload;
  await doc.deleteOne();
  return payload;
}

module.exports = { issue, verify };
