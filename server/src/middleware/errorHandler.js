const config = require('../config/env');
const ApiError = require('../utils/ApiError');

const notFound = (req, _res, next) => next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, _next) => {
  let status = err.status || 500;
  let message = err.message || 'Server error';
  let details = err.details;

  if (err.name === 'ValidationError' && err.errors) {
    status = 400;
    details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    message = details.map((d) => d.message).join('; ');
  } else if (err.name === 'CastError') {
    status = 400;
    message = `Invalid ${err.path}`;
  } else if (err.code === 11000) {
    status = 409;
    const field = Object.keys(err.keyPattern || {})[0] || 'value';
    message = `That ${field} is already in use`;
  } else if (err.name === 'MulterError') {
    status = 400;
  }

  if (status >= 500) console.error(`[error] ${req.id || '-'} ${req.method} ${req.originalUrl}`, err);

  res.status(status).json({
    status: false,
    message: status >= 500 && config.isProd ? 'Something went wrong on our side.' : message,
    ...(details ? { details } : {}),
    ...(status >= 500 && req.id ? { requestId: req.id } : {}),
    ...(!config.isProd && status >= 500 ? { stack: err.stack } : {}),
  });
};

module.exports = { notFound, errorHandler };
