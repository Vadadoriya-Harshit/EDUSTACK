const mongoose = require('mongoose');

const submissionSchema = new mongoose.Schema(
  {
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
    assignmentId: { type: mongoose.Schema.Types.ObjectId, required: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    fileUrl: { type: String, required: true },
    fileName: String,
    fileSize: Number,
    note: { type: String, maxlength: 1000 },
    points: Number,
    feedback: String,
    gradedAt: Date,
    status: { type: String, enum: ['submitted', 'graded'], default: 'submitted' },
  },
  { timestamps: true }
);

submissionSchema.index({ course: 1, assignmentId: 1, student: 1 }, { unique: true });

module.exports = mongoose.model('Submission', submissionSchema);
