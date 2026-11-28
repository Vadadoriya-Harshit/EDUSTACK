const router = require('express').Router();
const Joi = require('joi');
const Message = require('../../models/Message');
const auth = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const svc = require('../courses/courses.service');
const asyncHandler = require('../../utils/asyncHandler');

// Message history. Realtime delivery happens over Socket.IO (src/socket.js).
router.get('/:courseId', auth.anyUser, validate(Joi.object({ channel: Joi.string().valid('community', 'personal').default('community'), before: Joi.date().iso(), limit: Joi.number().integer().min(1).max(100).default(50) }), 'query'),
  asyncHandler(async (req, res) => {
    const course = await svc.getCourseOr404(req.params.courseId, 'instructor');
    if (!svc.canManage(req.user, course)) await svc.requireEnrollment(course._id, req.user._id);
    const f = { course: course._id, channel: req.query.channel };
    if (req.query.before) f.createdAt = { $lt: req.query.before };
    if (req.query.channel === 'personal') f.$or = [{ sender: req.user._id }, { recipient: req.user._id }];
    const messages = (await Message.find(f).sort('-createdAt').limit(req.query.limit).lean()).reverse();
    res.json({ status: true, data: { messages } });
  }));

module.exports = router;
