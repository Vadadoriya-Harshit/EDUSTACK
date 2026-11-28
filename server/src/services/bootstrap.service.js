const bcrypt = require('bcrypt');
const config = require('../config/env');
const User = require('../models/User');

// Creates the first administrator from environment variables. No credentials live in code.
async function recoverJobs() {
  try { await require('./transcribe.service').recoverStuckJobs(); await require('./storage.service').cleanTmp(); } catch (e) { console.error('[bootstrap]', e.message); }
}

async function ensureAdmin() {
  const { email, password } = config.admin;
  if (!email || !password) return null;
  if (await User.exists({ role: 'admin' })) return null;
  const admin = await User.create({
    username: 'admin', email, firstName: 'System', lastName: 'Admin', role: 'admin',
    passwordHash: await bcrypt.hash(password, 12),
  });
  console.log(`[bootstrap] Administrator created for ${email}`);
  return admin;
}

module.exports = { ensureAdmin, recoverJobs };
