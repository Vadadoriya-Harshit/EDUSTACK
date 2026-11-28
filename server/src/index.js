const http = require('http');
const mongoose = require('mongoose');
const config = require('./config/env');
const { connectDB } = require('./config/db');
const { createApp } = require('./app');
const { ensureAdmin, recoverJobs } = require('./services/bootstrap.service');
const { attachSocket } = require('./socket');

async function main() {
  await connectDB();
  await ensureAdmin();
  await recoverJobs();
  const server = http.createServer(createApp());
  attachSocket(server);
  server.listen(config.port, () => console.log(`[edustack] API listening on :${config.port} (${config.env})`));

  const shutdown = async (signal) => {
    console.log(`[edustack] ${signal} received, shutting down`);
    server.close(async () => {
      await mongoose.connection.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  ['SIGINT', 'SIGTERM'].forEach((s) => process.on(s, () => shutdown(s)));
}

process.on('unhandledRejection', (e) => console.error('[unhandledRejection]', e));
main().catch((e) => {
  console.error('[fatal]', e.message);
  process.exit(1);
});
