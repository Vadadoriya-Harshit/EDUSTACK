require('../src/config/env');
const mongoose = require('mongoose');
const { connectDB } = require('../src/config/db');
const { ensureAdmin } = require('../src/services/bootstrap.service');

(async () => {
  await connectDB();
  const created = await ensureAdmin();
  console.log(created ? 'Admin created.' : 'Admin already exists or ADMIN_EMAIL/ADMIN_PASSWORD not set.');
  await mongoose.connection.close();
})();
