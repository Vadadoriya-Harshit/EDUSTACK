const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  role: { type: String, enum: ['user', 'assistant'], required: true },
  text: { type: String, default: '', maxlength: 20000 },
  imageUrl: String,
  at: { type: Date, default: Date.now },
}, { _id: true });

// Private conversations with the AI Assistant (only the owner can read them).
const aiChatSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, default: 'New chat', maxlength: 80 },
  mode: { type: String, enum: ['general', 'study', 'coder', 'writer', 'interview', 'simple'], default: 'general' },
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course' },
  language: { type: String, default: '', maxlength: 30 },
  messages: [messageSchema],
}, { timestamps: true });
aiChatSchema.index({ user: 1, updatedAt: -1 });

module.exports = mongoose.model('AiChat', aiChatSchema);
