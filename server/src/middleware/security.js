const helmet = require('helmet');
const cors = require('cors');
const config = require('../config/env');

// Strips Mongo operator injection ({"$gt": ""}) and dotted keys from user input.
function clean(value) {
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      if (key.startsWith('$') || key.includes('.')) delete value[key];
      else value[key] = clean(value[key]);
    }
  }
  return value;
}
const sanitize = (req, _res, next) => {
  if (req.body) clean(req.body);
  if (req.params) clean(req.params);
  if (req.query) clean(req.query);
  next();
};

const corsMiddleware = cors({
  origin(origin, cb) {
    // No Origin header = same-origin, curl, or server-to-server: allow.
    if (!origin || config.clientOrigins.includes(origin)) return cb(null, true);
    return cb(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  maxAge: 600,
});

const helmetMiddleware = helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: false, // API only; the SPA host sets its own CSP
});

module.exports = { sanitize, corsMiddleware, helmetMiddleware };
