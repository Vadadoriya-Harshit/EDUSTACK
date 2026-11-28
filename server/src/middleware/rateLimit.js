const rateLimit = require('express-rate-limit');
const config = require('../config/env');

const make = (windowMs, limit, message) =>
  rateLimit({
    windowMs,
    limit: config.isTest ? 10000 : limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { status: false, message },
  });

module.exports = {
  global: make(60 * 1000, 300, 'Too many requests, slow down.'),
  auth: make(15 * 60 * 1000, 30, 'Too many authentication attempts. Try again in 15 minutes.'),
  otp: make(10 * 60 * 1000, 8, 'Too many code requests. Try again later.'),
  ai: make(60 * 1000, 20, 'AI rate limit reached. Please wait a moment.'),
  upload: make(10 * 60 * 1000, 120, 'Too many uploads. Please wait a few minutes.'),
};
