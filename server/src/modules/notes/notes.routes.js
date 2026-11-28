const router = require('express').Router();
const Joi = require('joi');
const Note = require('../../models/Note');
const auth = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const svc = require('../courses/courses.service');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');

const id = Joi.string().hex().length(24);
router.use(auth.student);

router.get('/', validate(Joi.object({ courseId: id.required(), lessonId: id }), 'query'), asyncHandler(async (req, res) => {
  await svc.requireEnrollment(req.query.courseId, req.user._id);
  const f = { user: req.user._id, course: req.query.courseId, ...(req.query.lessonId ? { lessonId: req.query.lessonId } : {}) };
  res.json({ status: true, data: { notes: await Note.find(f).sort('-createdAt').limit(200).lean() } });
}));

router.post('/', validate(Joi.object({ courseId: id.required(), lessonId: id.required(), text: Joi.string().trim().min(1).max(2000).required() })), asyncHandler(async (req, res) => {
  const course = await svc.getCourseOr404(req.body.courseId);
  await svc.requireEnrollment(course._id, req.user._id);
  if (!course.sessions.id(req.body.lessonId)) throw ApiError.notFound('Lesson not found');
  const note = await Note.create({ user: req.user._id, course: course._id, lessonId: req.body.lessonId, text: req.body.text });
  res.status(201).json({ status: true, data: { note } });
}));

router.delete('/:id', validate(Joi.object({ id: id.required() }), 'params'), asyncHandler(async (req, res) => {
  const r = await Note.deleteOne({ _id: req.params.id, user: req.user._id });
  if (!r.deletedCount) throw ApiError.notFound('Note not found');
  res.json({ status: true });
}));

module.exports = router;
