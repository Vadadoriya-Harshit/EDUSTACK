const Joi = require('joi');

const id = Joi.string().hex().length(24);
// Uploaded files are stored as /uploads/... paths (legacy https links remain valid).
const fileUrl = Joi.string().max(500).pattern(/^(\/uploads\/[\w\-./]+|https?:\/\/.+)$/).messages({ 'string.pattern.base': 'Upload a file instead of pasting a link' });

const courseBase = {
  name: Joi.string().trim().min(3).max(140),
  description: Joi.string().trim().max(4000).allow(''),
  syllabus: Joi.string().trim().max(8000).allow(''),
  highlight: Joi.string().trim().max(300).allow(''),
  category: Joi.string().trim().max(60).allow(''),
  level: Joi.string().valid('beginner', 'intermediate', 'advanced'),
  thumbnailUrl: fileUrl.allow(''),
  isFree: Joi.boolean(),
  price: Joi.number().min(0).max(1000000),
  durationHours: Joi.number().min(0).max(1000),
};

const question = Joi.object({
  question: Joi.string().trim().min(3).required(),
  options: Joi.array().items(Joi.string().trim().min(1)).min(2).max(8).required(),
  correctIndex: Joi.number().integer().min(0).required(),
  explanation: Joi.string().trim().allow('').max(1000),
}).custom((q, helpers) => (q.correctIndex >= q.options.length ? helpers.error('any.invalid') : q), 'correctIndex in range')
  .messages({ 'any.invalid': 'correctIndex must point to one of the options' });

module.exports = {
  id,
  create: Joi.object({ ...courseBase, name: courseBase.name.required() }),
  update: Joi.object(courseBase).min(1),
  status: Joi.object({ status: Joi.string().valid('draft', 'published', 'archived').required() }),
  list: Joi.object({
    q: Joi.string().trim().max(100),
    category: Joi.string().trim().max(60),
    level: Joi.string().valid('beginner', 'intermediate', 'advanced'),
    isFree: Joi.boolean(),
    sort: Joi.string().max(40),
    page: Joi.number().integer().min(1),
    limit: Joi.number().integer().min(1).max(100),
  }),
  session: Joi.object({
    name: Joi.string().trim().min(2).max(140).required(),
    url: fileUrl.required(),
    kind: Joi.string().valid('video', 'audio', 'pdf', 'image', 'document', 'file'),
    fileName: Joi.string().max(120),
    sizeBytes: Joi.number().min(0),
    category: Joi.string().trim().max(60).allow(''),
    durationMin: Joi.number().min(0).max(1000),
    transcript: Joi.string().max(200000).allow(''),
  }),
  quiz: Joi.object({
    title: Joi.string().trim().min(2).max(140).required(),
    timeLimitMin: Joi.number().integer().min(1).max(240),
    passPercent: Joi.number().min(0).max(100),
    maxAttempts: Joi.number().integer().min(1).max(20),
    questions: Joi.array().items(question).min(1).max(100).required(),
  }),
  submitQuiz: Joi.object({
    answers: Joi.array().items(Joi.number().integer().min(0).allow(null)).required(),
    durationSec: Joi.number().min(0).max(86400),
  }),
  block: Joi.object({ blocked: Joi.boolean().required() }),
};
