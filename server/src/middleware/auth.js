const jwt = require('jsonwebtoken');
const config = require('../config/env');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function extractToken(req) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) return { token: header.slice(7), via: 'bearer' };
  if (req.cookies && req.cookies.token) return { token: req.cookies.token, via: 'cookie' };
  return { token: null, via: null };
}

async function resolveUser(req) {
  const { token, via } = extractToken(req);
  if (!token) return null;

  // CSRF defence for cookie sessions: state-changing calls must carry a custom header,
  // which browsers only send cross-origin after a CORS preflight against our allowlist.
  if (via === 'cookie' && !SAFE_METHODS.has(req.method) && req.get('x-requested-with') !== 'edustack') {
    throw ApiError.forbidden('Missing CSRF header');
  }

  let payload;
  try {
    payload = jwt.verify(token, config.jwt.secret);
  } catch {
    throw ApiError.unauthorized('Session expired or invalid. Please sign in again.');
  }

  // Always re-check the database: blocked users and revoked tokens are rejected immediately.
  const user = await User.findById(payload.sub).select('+tokenVersion');
  if (!user) throw ApiError.unauthorized('Account no longer exists');
  if (user.isBlocked) throw ApiError.forbidden('Your account has been blocked. Contact support.');
  if (payload.tv !== user.tokenVersion) throw ApiError.unauthorized('Session revoked. Please sign in again.');
  return user;
}

const authenticate = asyncHandler(async (req, _res, next) => {
  const user = await resolveUser(req);
  if (!user) throw ApiError.unauthorized();
  req.user = user;
  next();
});

// Populates req.user when a valid session exists; never fails for anonymous visitors.
const optionalAuth = asyncHandler(async (req, _res, next) => {
  try {
    req.user = (await resolveUser(req)) || null;
  } catch {
    req.user = null;
  }
  next();
});

const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) return next(ApiError.unauthorized());
  if (!roles.includes(req.user.role)) return next(ApiError.forbidden(`Requires role: ${roles.join(' or ')}`));
  next();
};

module.exports = {
  authenticate,
  optionalAuth,
  requireRole,
  student: [authenticate, requireRole('student')],
  instructor: [authenticate, requireRole('instructor', 'admin')],
  admin: [authenticate, requireRole('admin')],
  anyUser: [authenticate],
  resolveUser,
};
