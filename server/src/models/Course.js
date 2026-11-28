const mongoose = require('mongoose');
const crypto = require('crypto');

const newCode = () => `CRS-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

const recordedSessionSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  url: { type: String, required: true }, // an /uploads/... path (or a legacy https link)
  kind: { type: String, enum: ['video', 'audio', 'pdf', 'image', 'document', 'file', 'live-recording'], default: 'video' },
  source: { type: String, enum: ['upload', 'live', 'link'], default: 'upload' },
  fileName: String,
  sizeBytes: Number,
  durationSec: Number,
  transcriptStatus: { type: String, enum: ['none', 'processing', 'ready', 'failed'], default: 'none' },
  transcriptSource: { type: String, enum: ['manual', 'ai', 'live'] },
  liveSessionId: mongoose.Schema.Types.ObjectId,
  category: { type: String, default: 'General', trim: true },
  durationMin: { type: Number, min: 0 },
  order: { type: Number, default: 0 },
  // Instructor-provided transcript/notes; used to ground the AI tutor (Phase 4).
  transcript: { type: String, select: false },
});

const liveSessionSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  scheduledAt: { type: Date, required: true },
  roomId: { type: String, required: true, default: () => `LIVE-${crypto.randomBytes(5).toString('hex').toUpperCase()}` },
  status: { type: String, enum: ['scheduled', 'live', 'ended'], default: 'scheduled' },
  startedAt: Date,
  endedAt: Date,
  recording: {
    status: { type: String, enum: ['none', 'recording', 'processing', 'ready', 'failed'], default: 'none' },
    bytes: { type: Number, default: 0 },
    seq: { type: Number, default: 0 },
    lessonId: mongoose.Schema.Types.ObjectId,
    durationSec: Number,
  },
});

const questionSchema = new mongoose.Schema({
  question: { type: String, required: true, trim: true },
  options: {
    type: [String],
    validate: [(v) => v.length >= 2 && v.length <= 8, 'A question needs 2-8 options'],
  },
  correctIndex: { type: Number, required: true, min: 0 },
  explanation: { type: String, trim: true },
});

const quizSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  timeLimitMin: { type: Number, default: 20, min: 1, max: 240 },
  passPercent: { type: Number, default: 50, min: 0, max: 100 },
  maxAttempts: { type: Number, default: 3, min: 1 },
  questions: [questionSchema],
});

const assignmentSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, trim: true },
  attachments: [{ name: String, url: String, size: Number, mime: String, _id: false }],
  dueDate: { type: Date },
  maxPoints: { type: Number, default: 100 },
});

const courseSchema = new mongoose.Schema(
  {
    code: { type: String, unique: true, default: newCode },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, trim: true, maxlength: 4000 },
    syllabus: { type: String, trim: true },
    highlight: { type: String, trim: true },
    category: { type: String, trim: true, index: true },
    level: { type: String, enum: ['beginner', 'intermediate', 'advanced'], default: 'beginner' },
    thumbnailUrl: String,
    instructor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: { type: String, enum: ['draft', 'published', 'archived'], default: 'draft', index: true },
    isFree: { type: Boolean, default: true },
    price: { type: Number, default: 0, min: 0 },
    durationHours: { type: Number, min: 0 },
    sessions: [recordedSessionSchema],
    liveSessions: [liveSessionSchema],
    quizzes: [quizSchema],
    assignments: [assignmentSchema],
    enrollmentCount: { type: Number, default: 0 },
    ratingAvg: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0 },
    aiIndexedAt: Date,
  },
  { timestamps: true }
);

courseSchema.index({ name: 'text', description: 'text', category: 'text' });
courseSchema.index({ status: 1, category: 1, createdAt: -1 });

courseSchema.pre('validate', function normalizePrice(next) {
  if (this.isFree) this.price = 0;
  else if (!this.price || this.price <= 0) return next(new Error('Paid courses need a price greater than 0'));
  next();
});

module.exports = mongoose.model('Course', courseSchema);
