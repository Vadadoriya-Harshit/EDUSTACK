const express = require('express');
const cookieParser = require('cookie-parser');
const compression = require('compression');
const morgan = require('morgan');
const mongoose = require('mongoose');
const crypto = require('crypto');
const config = require('./config/env');
const { helmetMiddleware, corsMiddleware, sanitize } = require('./middleware/security');
const limits = require('./middleware/rateLimit');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const storage = require('./services/storage.service');
const path = require('path');

function createApp(options = {}) {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Correlate logs and error reports: every request gets an id, echoed in the X-Request-Id header.
  app.use((req, res, next) => { req.id = String(req.get('x-request-id') || crypto.randomUUID()).slice(0, 64); res.setHeader('X-Request-Id', req.id); next(); });
  morgan.token('id', (req) => req.id);
  app.use(helmetMiddleware);
  app.use(corsMiddleware);
  app.use(compression());
  if (!config.isTest) app.use(morgan(config.isProd ? ':id :remote-addr :method :url :status :res[content-length] - :response-time ms' : 'dev'));
  app.use(express.json({
    limit: '1mb',
    verify: (req, _res, buf) => { req.rawBody = buf; },
  }));
  app.use(cookieParser());
  app.use(sanitize);

  // Uploaded files: random unguessable names, long cache, range requests for video seeking, never sniffed as HTML.
  storage.init();
  app.use('/uploads', express.static(storage.root, {
    maxAge: '7d', index: false, dotfiles: 'deny', fallthrough: false,
    setHeaders: (res, file) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      if (/\.(txt|md|csv|json|py|js|ts|java|c|cpp|h|cs|go|rs|sql|sh|ipynb|log)$/i.test(file)) { res.setHeader('Content-Type', 'text/plain; charset=utf-8'); res.setHeader('Content-Disposition', `attachment; filename="${path.basename(file)}"`); }
      else if (/\.(zip|docx|pptx|xlsx)$/i.test(file)) res.setHeader('Content-Disposition', `attachment; filename="${path.basename(file)}"`);
    },
  }));

  // Liveness / readiness for load balancers and Docker health checks
  app.get('/health', (_req, res) => res.json({ status: 'ok', uptime: process.uptime() }));
  if (typeof options.beforeRoutes === 'function') app.use(options.beforeRoutes);
  app.get('/ready', (_req, res) => {
    const ready = mongoose.connection.readyState === 1;
    res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'not-ready' });
  });

  app.use('/api', limits.global);
  app.use('/api/uploads', require('./modules/uploads/uploads.routes'));
  app.use('/api/auth', require('./modules/auth/auth.routes'));
  app.use('/api/users', require('./modules/users/users.routes'));
  app.use('/api/courses', require('./modules/learning/learning.routes')); // before courses: static paths like /certificates/verify
  app.use('/api/courses', require('./modules/live/live.routes'));
  app.use('/api/courses', require('./modules/engage/engage.routes'));
  app.use('/api/courses', require('./modules/courses/courses.routes'));
  app.use('/api/notes', require('./modules/notes/notes.routes'));
  app.use('/api/gamification', require('./modules/gamification/gamification.routes'));
  app.use('/api/payments', require('./modules/payments/payments.routes'));
  app.use('/api/chat', require('./modules/chat/chat.routes'));
  app.use('/api/ai', require('./modules/ai/ai.routes'));
  app.use('/api/assistant', require('./modules/assistant/assistant.routes'));
  app.use('/api/analytics', require('./modules/analytics/analytics.routes'));
  app.use('/api/admin', require('./modules/admin/admin.routes'));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
