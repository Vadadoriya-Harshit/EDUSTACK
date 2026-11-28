const Notification = require('../models/Notification');

async function notify(userId, { type = 'system', title, body, link }) {
  try {
    return await Notification.create({ user: userId, type, title, body, link });
  } catch (e) {
    console.error('[notify]', e.message);
    return null;
  }
}

async function notifyMany(userIds, payload) {
  if (!userIds.length) return;
  try {
    await Notification.insertMany(userIds.map((user) => ({ user, ...payload })));
  } catch (e) {
    console.error('[notifyMany]', e.message);
  }
}

module.exports = { notify, notifyMany };
