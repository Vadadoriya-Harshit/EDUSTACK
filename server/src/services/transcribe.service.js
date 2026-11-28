// AI transcription of uploaded lessons and live-class recordings via Gemini (Files API).
const Course = require('../models/Course');
const ai = require('./ai.service');
const storage = require('./storage.service');
const rag = require('./rag.service');

const MIME = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4' };
const set = (courseId, sessionId, fields) => Course.updateOne({ _id: courseId, 'sessions._id': sessionId }, { $set: Object.fromEntries(Object.entries(fields).map(([k, v]) => [`sessions.$.${k}`, v])) });

// Starts a background job. Returns immediately; poll the course to see transcriptStatus.
async function start(courseId, sessionId) {
  const course = await Course.findOne({ _id: courseId, 'sessions._id': sessionId }).select('sessions').lean();
  const s = course?.sessions.find((x) => String(x._id) === String(sessionId));
  if (!s) throw new Error('Lesson not found');
  const abs = storage.urlToPath(s.url);
  const pathStr = abs || (storage.isBlobUrl(s.url) ? new URL(s.url).pathname : '');
  const ext = pathStr ? pathStr.split('.').pop().toLowerCase() : '';
  if (!pathStr || !MIME[ext]) throw Object.assign(new Error('Only uploaded video or audio files can be transcribed.'), { status: 400 });
  await set(courseId, sessionId, { transcriptStatus: 'processing' });
  setImmediate(async () => {
    try {
      const text = await storage.withLocalFile(s.url, (localPath) => ai.transcribeFile(localPath, MIME[ext]));
      await set(courseId, sessionId, { transcript: text.slice(0, 190000), transcriptStatus: 'ready', transcriptSource: 'ai' });
      rag.invalidate(courseId);
    } catch (e) {
      console.error('[transcribe]', e.message);
      await set(courseId, sessionId, { transcriptStatus: 'failed' });
    }
  });
}

// After a server restart, jobs that were running can never finish: mark them failed so the UI offers a retry.
async function recoverStuckJobs() {
  await Course.updateMany({ 'sessions.transcriptStatus': 'processing' }, { $set: { 'sessions.$[s].transcriptStatus': 'failed' } }, { arrayFilters: [{ 's.transcriptStatus': 'processing' }] });
}

module.exports = { start, recoverStuckJobs };
