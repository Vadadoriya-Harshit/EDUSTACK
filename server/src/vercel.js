const http = require('http');
const { connectDB } = require('./config/db');
const { createApp } = require('./app');
const { ensureAdmin } = require('./services/bootstrap.service');
const { attachSocket } = require('./socket');

let bootPromise = null;

function ensureReady() {
  if (!bootPromise) {
    bootPromise = connectDB()
      .then(() => ensureAdmin())
      .catch((err) => {
        bootPromise = null;
        throw err;
      });
  }
  return bootPromise;
}

const app = createApp({
  beforeRoutes: async (_req, _res, next) => {
    try {
      await ensureReady();
      next();
    } catch (err) {
      next(err);
    }
  },
});

const server = http.createServer(app);
attachSocket(server);

module.exports = server;
