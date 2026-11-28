const jwt = require('jsonwebtoken');
const config = require('../config/env');

const COOKIE_MAX_AGE_MS = 4 * 24 * 60 * 60 * 1000;

function signToken(user) {
  return jwt.sign({ sub: String(user._id), role: user.role, tv: user.tokenVersion || 0 }, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn,
  });
}

const cookieOptions = () => ({
  httpOnly: true, // not readable by JavaScript => XSS cannot steal the session
  secure: config.isProd,
  sameSite: config.isProd ? 'none' : 'lax',
  path: '/',
  maxAge: COOKIE_MAX_AGE_MS,
});

function setSessionCookie(res, user) {
  res.cookie('token', signToken(user), cookieOptions());
}

function clearSessionCookie(res) {
  const { maxAge, ...opts } = cookieOptions();
  res.clearCookie('token', opts);
}

module.exports = { signToken, setSessionCookie, clearSessionCookie };
