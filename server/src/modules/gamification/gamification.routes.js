const router = require('express').Router();
const Joi = require('joi');
const UserStats = require('../../models/UserStats');
const XpEvent = require('../../models/XpEvent');
const auth = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const asyncHandler = require('../../utils/asyncHandler');
const G = require('../../utils/gamification');

const ok = (res, data) => res.json({ status: true, data });
const shortName = (u) => `${u.firstName} ${(u.lastName || '').slice(0, 1)}.`.trim(); // privacy: first name + initial

router.get('/me', auth.student, asyncHandler(async (req, res) => {
  const stats = (await UserStats.findOne({ user: req.user._id }).lean()) || { xp: 0, streak: 0, longestStreak: 0, badges: [], counters: {} };
  const earned = new Map((stats.badges || []).map((b) => [b.key, b.earnedAt]));
  ok(res, {
    xp: stats.xp, streak: stats.streak, longestStreak: stats.longestStreak, counters: stats.counters, ...G.progressInLevel(stats.xp),
    badges: G.BADGES.map((b) => ({ key: b.key, name: b.name, desc: b.desc, icon: b.icon, earnedAt: earned.get(b.key) || null })),
  });
}));

router.get('/leaderboard', auth.student, validate(Joi.object({ scope: Joi.string().valid('week', 'all').default('week') }), 'query'), asyncHandler(async (req, res) => {
  let rows;
  if (req.query.scope === 'all') {
    rows = (await UserStats.find({ xp: { $gt: 0 } }).sort('-xp').limit(500).populate('user', 'firstName lastName avatarUrl role isBlocked').lean())
      .filter((r) => r.user && r.user.role === 'student' && !r.user.isBlocked).map((r) => ({ user: r.user, xp: r.xp }));
  } else {
    const since = new Date(Date.now() - 7 * 864e5);
    const agg = await XpEvent.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: '$user', xp: { $sum: '$xp' } } }, { $sort: { xp: -1 } }, { $limit: 500 },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'u' } }, { $unwind: '$u' }, { $match: { 'u.role': 'student', 'u.isBlocked': false } }]);
    rows = agg.map((r) => ({ user: { _id: r._id, firstName: r.u.firstName, lastName: r.u.lastName, avatarUrl: r.u.avatarUrl }, xp: r.xp }));
  }
  const ranked = rows.map((r, i) => ({ rank: i + 1, id: String(r.user._id), name: shortName(r.user), avatarUrl: r.user.avatarUrl, xp: r.xp, level: G.levelFromXp(r.xp), me: String(r.user._id) === String(req.user._id) }));
  const mine = ranked.find((r) => r.me) || null;
  ok(res, { scope: req.query.scope, top: ranked.slice(0, 10), me: mine });
}));

module.exports = router;
