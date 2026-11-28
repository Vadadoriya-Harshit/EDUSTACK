const router = require('express').Router();
const os = require('os');
const mongoose = require('mongoose');
const Joi = require('joi');
const bcrypt = require('bcrypt');
const config = require('../../config/env');
const User = require('../../models/User');
const Course = require('../../models/Course');
const Enrollment = require('../../models/Enrollment');
const QuizAttempt = require('../../models/QuizAttempt');
const Submission = require('../../models/Submission');
const Review = require('../../models/Review');
const Note = require('../../models/Note');
const Message = require('../../models/Message');
const Announcement = require('../../models/Announcement');
const Certificate = require('../../models/Certificate');
const LiveSessionLog = require('../../models/LiveSessionLog');
const Notification = require('../../models/Notification');
const AiChat = require('../../models/AiChat');
const UserStats = require('../../models/UserStats');
const XpEvent = require('../../models/XpEvent');
const OtpToken = require('../../models/OtpToken');
const ActivityLog = require('../../models/ActivityLog');
const auth = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const audit = require('../../services/audit.service');
const storage = require('../../services/storage.service');
const { notify } = require('../../services/notification.service');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const { parsePage, pageResult, escapeRegex } = require('../../utils/pagination');

const idParam = validate(Joi.object({ id: Joi.string().hex().length(24).required() }).unknown(true), 'params');
const createUserSchema = Joi.object({
  username: Joi.string().alphanum().min(3).max(30).required(),
  email: Joi.string().email().lowercase().trim().required(),
  firstName: Joi.string().trim().min(1).max(50).required(),
  lastName: Joi.string().trim().min(1).max(50).required(),
  password: Joi.string().min(8).max(128).pattern(/[A-Za-z]/, 'letter').pattern(/\d/, 'number').required()
    .messages({ 'string.pattern.name': 'Password must contain at least one letter and one number' }),
  dob: Joi.date().iso().max('now').optional().allow('', null),
  role: Joi.string().valid('student', 'instructor', 'admin').default('student'),
});

router.use(auth.admin);
const ok = (res, data) => res.json({ status: true, data });
const daysAgo = (n) => new Date(Date.now() - n * 864e5);

router.get('/stats', asyncHandler(async (_req, res) => {
  const [roles, courseStatus, enrollments, attempts, signups, topCourses, active7d] = await Promise.all([
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    Course.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Enrollment.countDocuments(),
    QuizAttempt.aggregate([{ $group: { _id: null, count: { $sum: 1 }, avg: { $avg: '$percentage' } } }]),
    User.aggregate([
      { $match: { createdAt: { $gte: daysAgo(30) } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Course.find({ status: 'published' }).sort('-enrollmentCount').limit(5).select('name enrollmentCount category').lean(),
    User.countDocuments({ lastLoginAt: { $gte: daysAgo(7) } }),
  ]);
  ok(res, {
    users: Object.fromEntries(roles.map((r) => [r._id, r.count])),
    courses: Object.fromEntries(courseStatus.map((r) => [r._id, r.count])),
    enrollments,
    quizAttempts: attempts[0]?.count || 0,
    averageQuizScore: Math.round(attempts[0]?.avg || 0),
    activeUsers7d: active7d,
    signupsLast30Days: signups.map((s) => ({ date: s._id, count: s.count })),
    topCourses,
  });
}));

const userFilter = (q) => {
  const f = {};
  if (q.role) f.role = q.role;
  if (q.status === 'blocked') f.isBlocked = true;
  if (q.status === 'active') f.isBlocked = false;
  if (q.q) {
    const rx = new RegExp(escapeRegex(q.q), 'i');
    f.$or = [{ firstName: rx }, { lastName: rx }, { email: rx }, { username: rx }];
  }
  return f;
};

router.get('/users', validate(Joi.object({
  role: Joi.string().valid('student', 'instructor', 'admin'), status: Joi.string().valid('active', 'blocked'),
  q: Joi.string().max(100), sort: Joi.string(), page: Joi.number().integer().min(1), limit: Joi.number().integer().min(1).max(100),
}), 'query'), asyncHandler(async (req, res) => {
  const p = parsePage(req.query, { sortable: ['createdAt', 'lastLoginAt', 'firstName', 'email'], defaultLimit: 15 });
  const f = userFilter(req.query);
  const [items, total] = await Promise.all([User.find(f).sort(p.sort).skip(p.skip).limit(p.limit), User.countDocuments(f)]);
  ok(res, pageResult(items, total, p));
}));

router.post('/users', validate(createUserSchema), asyncHandler(async (req, res) => {
  const { username, email, firstName, lastName, password, dob, role } = req.body;
  const [emailTaken, nameTaken] = await Promise.all([User.exists({ email }), User.exists({ username })]);
  if (emailTaken) throw ApiError.conflict('Email already registered');
  if (nameTaken) throw ApiError.conflict('Username already taken');
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({ username, email, firstName, lastName, role, passwordHash, ...(dob ? { dob } : {}) });
  audit.record(req, 'admin.user_create', 'User', user._id, { role: user.role, email: user.email });
  res.status(201).json({ status: true, data: { user } });
}));

router.patch('/users/:id/block', idParam, validate(Joi.object({ blocked: Joi.boolean().required(), reason: Joi.string().max(300).allow('') })),
  asyncHandler(async (req, res) => {
    if (String(req.user._id) === req.params.id) throw ApiError.badRequest('You cannot block your own account');
    const user = await User.findById(req.params.id).select('+tokenVersion');
    if (!user) throw ApiError.notFound('User not found');
    if (user.role === 'admin') throw ApiError.forbidden('Administrators cannot be blocked');
    user.isBlocked = req.body.blocked;
    user.tokenVersion += 1; // kicks active sessions immediately
    await user.save();
    audit.record(req, req.body.blocked ? 'admin.user_block' : 'admin.user_unblock', 'User', user._id, { reason: req.body.reason });
    notify(user._id, { type: 'system', title: req.body.blocked ? 'Account blocked' : 'Account restored', body: req.body.reason });
    ok(res, { user });
  }));

router.patch('/users/:id/role', idParam, validate(Joi.object({ role: Joi.string().valid('student', 'instructor', 'admin').required() })),
  asyncHandler(async (req, res) => {
    if (String(req.user._id) === req.params.id) throw ApiError.badRequest('You cannot change your own role');
    const user = await User.findById(req.params.id).select('+tokenVersion');
    if (!user) throw ApiError.notFound('User not found');
    if (user.role === req.body.role) return ok(res, { user });
    if (user.role === 'admin' && req.body.role !== 'admin' && (await User.countDocuments({ role: 'admin' })) <= 1) {
      throw ApiError.badRequest('Cannot demote the last administrator');
    }
    const from = user.role;
    user.role = req.body.role;
    user.tokenVersion += 1; // invalidate existing JWTs carrying the old role
    await user.save();
    audit.record(req, 'admin.user_role', 'User', user._id, { from, to: user.role });
    notify(user._id, { type: 'system', title: 'Account role updated', body: `Your role was changed from ${from} to ${user.role}. Please sign in again.` });
    ok(res, { user });
  }));

router.delete('/users/:id', idParam, asyncHandler(async (req, res) => {
  if (String(req.user._id) === req.params.id) throw ApiError.badRequest('You cannot delete your own account');
  const user = await User.findById(req.params.id);
  if (!user) throw ApiError.notFound('User not found');
  if (user.role === 'admin') throw ApiError.forbidden('Administrators cannot be deleted');

  const ownedCourses = await Course.find({ instructor: user._id }).lean();
  const ownedIds = ownedCourses.map((c) => c._id);
  const ownedSet = new Set(ownedIds.map(String));
  const [enrolledIds, reviewedIds, subs, chats] = await Promise.all([
    Enrollment.find({ student: user._id }).distinct('course'),
    Review.find({ student: user._id }).distinct('course'),
    Submission.find({ $or: [{ student: user._id }, ...(ownedIds.length ? [{ course: { $in: ownedIds } }] : [])] }).select('fileUrl').lean(),
    AiChat.find({ user: user._id }).select('messages.imageUrl').lean(),
  ]);
  const remainingEnrolled = enrolledIds.filter((cid) => !ownedSet.has(String(cid)));
  const remainingReviewed = reviewedIds.filter((cid) => !ownedSet.has(String(cid)));

  const files = [
    user.avatarUrl,
    ...ownedCourses.flatMap((c) => [c.thumbnailUrl, ...(c.sessions || []).map((s) => s.url), ...(c.assignments || []).flatMap((a) => (a.attachments || []).map((f) => f.url))]),
    ...subs.map((s) => s.fileUrl),
    ...chats.flatMap((c) => (c.messages || []).map((m) => m.imageUrl)),
  ].filter(Boolean);

  const byUserOrCourse = (userField) => ({ $or: [{ [userField]: user._id }, ...(ownedIds.length ? [{ course: { $in: ownedIds } }] : [])] });
  await Promise.all([
    Enrollment.deleteMany(byUserOrCourse('student')),
    QuizAttempt.deleteMany(byUserOrCourse('student')),
    Submission.deleteMany(byUserOrCourse('student')),
    Review.deleteMany(byUserOrCourse('student')),
    Note.deleteMany(byUserOrCourse('user')),
    Announcement.deleteMany(byUserOrCourse('author')),
    Certificate.deleteMany(byUserOrCourse('student')),
    Message.deleteMany({ $or: [{ sender: user._id }, { recipient: user._id }, ...(ownedIds.length ? [{ course: { $in: ownedIds } }] : [])] }),
    ownedIds.length ? LiveSessionLog.deleteMany({ course: { $in: ownedIds } }) : Promise.resolve(),
    ownedIds.length ? Course.deleteMany({ _id: { $in: ownedIds } }) : Promise.resolve(),
    Notification.deleteMany({ user: user._id }),
    AiChat.deleteMany({ user: user._id }),
    UserStats.deleteMany({ user: user._id }),
    XpEvent.deleteMany({ user: user._id }),
    OtpToken.deleteMany({ email: user.email }),
    user.deleteOne(),
  ]);

  await Promise.all([
    ...remainingEnrolled.map(async (cid) => Course.updateOne({ _id: cid }, { enrollmentCount: await Enrollment.countDocuments({ course: cid }) })),
    ...remainingReviewed.map(async (cid) => {
      const [r] = await Review.aggregate([{ $match: { course: cid } }, { $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } }]);
      await Course.updateOne({ _id: cid }, { ratingAvg: r ? Math.round(r.avg * 10) / 10 : 0, ratingCount: r ? r.n : 0 });
    }),
  ]);
  storage.removeUrls(files);
  audit.record(req, 'admin.user_delete', 'User', user._id, { email: user.email, role: user.role, coursesRemoved: ownedIds.length });
  res.json({ status: true, message: 'User deleted' });
}));

router.get('/courses', asyncHandler(async (req, res) => {
  const p = parsePage(req.query, { sortable: ['createdAt', 'enrollmentCount', 'name'], defaultLimit: 15 });
  const f = {};
  if (req.query.status) f.status = req.query.status;
  if (req.query.q) f.name = new RegExp(escapeRegex(String(req.query.q)), 'i');
  const [items, total] = await Promise.all([
    Course.find(f).select('-sessions -liveSessions -quizzes -assignments').populate('instructor', 'firstName lastName email').sort(p.sort).skip(p.skip).limit(p.limit).lean(),
    Course.countDocuments(f),
  ]);
  ok(res, pageResult(items, total, p));
}));

router.get('/activity', asyncHandler(async (req, res) => {
  const p = parsePage(req.query, { sortable: ['createdAt'], defaultLimit: 25 });
  const f = req.query.action ? { action: new RegExp(`^${escapeRegex(String(req.query.action))}`) } : {};
  const [items, total] = await Promise.all([
    ActivityLog.find(f).populate('actor', 'firstName lastName role').sort(p.sort).skip(p.skip).limit(p.limit).lean(),
    ActivityLog.countDocuments(f),
  ]);
  ok(res, pageResult(items, total, p));
}));

router.get('/system', asyncHandler(async (_req, res) => {
  const t0 = Date.now();
  let dbOk = true;
  try { await mongoose.connection.db.admin().ping(); } catch { dbOk = false; }
  const mem = process.memoryUsage();
  ok(res, {
    status: dbOk ? 'healthy' : 'degraded',
    uptimeSec: Math.round(process.uptime()),
    node: process.version,
    env: config.env,
    database: { connected: dbOk, latencyMs: Date.now() - t0 },
    memory: { rssMb: Math.round(mem.rss / 1048576), heapUsedMb: Math.round(mem.heapUsed / 1048576), systemFreeMb: Math.round(os.freemem() / 1048576) },
    cpuLoad: os.loadavg()[0],
    storage: await require('../../services/storage.service').stats(),
    integrations: {
      gemini: !!config.gemini.apiKey, email: !!(config.mail.resendKey || config.mail.user), razorpay: !!(config.razorpay.keyId && config.razorpay.keySecret), storage: true,
    },
  });
}));

const csvCell = (v) => {
  let s = v instanceof Date ? v.toISOString() : v == null ? '' : String(v);
  if (/^[=+\-@]/.test(s)) s = `'${s}`; // neutralise spreadsheet formula injection
  return `"${s.replace(/"/g, '""')}"`;
};
router.get('/export/users.csv', asyncHandler(async (req, res) => {
  const users = await User.find(userFilter(req.query)).sort('-createdAt').limit(50000).lean();
  const head = ['id', 'username', 'email', 'firstName', 'lastName', 'role', 'blocked', 'createdAt', 'lastLoginAt'];
  const rows = users.map((u) => [u._id, u.username, u.email, u.firstName, u.lastName, u.role, u.isBlocked, u.createdAt, u.lastLoginAt].map(csvCell).join(','));
  audit.record(req, 'admin.export_users', 'User', null, { count: users.length });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="edustack-users.csv"');
  res.send([head.join(','), ...rows].join('\n'));
}));

module.exports = router;
