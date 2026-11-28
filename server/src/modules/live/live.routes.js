// Live-class recording pipeline. The host's browser records the class and streams WebM chunks while it runs
// (so a crash loses at most a few seconds); on "End class" it finalises and the recording becomes a lesson.
const router = require('express').Router();
const express = require('express');
const Joi = require('joi');
const fsp = require('fs/promises');
const config = require('../../config/env');
const Course = require('../../models/Course');
const Enrollment = require('../../models/Enrollment');
const LiveSessionLog = require('../../models/LiveSessionLog');
const auth = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const svc = require('../courses/courses.service');
const storage = require('../../services/storage.service');
const media = require('../../services/media.service');
const ai = require('../../services/ai.service');
const transcribe = require('../../services/transcribe.service');
const audit = require('../../services/audit.service');
const { notifyMany } = require('../../services/notification.service');
const { sniff } = require('../../utils/fileSniff');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');

const id = Joi.string().hex().length(24);
const params = validate(Joi.object({ id: id.required(), liveId: id.required() }).unknown(true), 'params');
const ok = (res, data) => res.json({ status: true, data });
const tmpName = (liveId) => `rec-${liveId}.webm`;

async function load(req) {
  const course = await svc.getManagedCourse(req);
  const ls = course.liveSessions.id(req.params.liveId);
  if (!ls) throw ApiError.notFound('Live session not found');
  return { course, ls };
}

router.post('/:id/live/:liveId/recording/chunk', params, auth.instructor, express.raw({ type: 'application/octet-stream', limit: '40mb' }), asyncHandler(async (req, res) => {
  const { course, ls } = await load(req);
  if (['ready', 'processing'].includes(ls.recording.status)) throw ApiError.conflict('This recording is already finalised');
  const seq = Number(req.query.seq);
  if (!Number.isInteger(seq) || seq < 0) throw ApiError.badRequest('seq is required');
  if (seq < ls.recording.seq) return ok(res, { seq: ls.recording.seq, duplicate: true }); // retry of a chunk we already have
  if (seq > ls.recording.seq) return res.status(409).json({ status: false, message: 'Out of order chunk', expected: ls.recording.seq });
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw ApiError.badRequest('Empty chunk');
  if (ls.recording.bytes + req.body.length > config.uploads.maxRecordingMb * 1024 * 1024) throw new ApiError(413, 'Recording size limit reached');
  if (seq === 0 && sniff(req.body.subarray(0, 64))?.kind !== 'video') throw ApiError.badRequest('Not a valid recording stream');
  await fsp.appendFile(storage.tmpPath(tmpName(ls._id)), req.body);
  await Course.updateOne({ _id: course._id, 'liveSessions._id': ls._id }, { $set: { 'liveSessions.$.recording.status': 'recording' }, $inc: { 'liveSessions.$.recording.bytes': req.body.length, 'liveSessions.$.recording.seq': 1 } });
  ok(res, { seq: seq + 1 });
}));

router.post('/:id/live/:liveId/recording/finalize', params, auth.instructor, validate(Joi.object({ durationSec: Joi.number().min(0).max(86400) })), asyncHandler(async (req, res) => {
  const { course, ls } = await load(req);
  if (ls.recording.status === 'ready') return ok(res, { lessonId: ls.recording.lessonId, already: true });
  if (ls.recording.status === 'processing') throw ApiError.conflict('Already being processed');
  const tmp = storage.tmpPath(tmpName(ls._id));
  const st = await fsp.stat(tmp).catch(() => null);
  if (!st || st.size < 2048) throw ApiError.badRequest('No recording data was received for this class');

  await Course.updateOne({ _id: course._id, 'liveSessions._id': ls._id }, { $set: { 'liveSessions.$.recording.status': 'processing' } });
  try {
    const name = storage.randomName('webm');
    const out = storage.tmpPath(`out-${name}`);
    if (!(await media.remuxWebm(tmp, out))) await fsp.copyFile(tmp, out); // no ffmpeg: keep the raw file (plays, but seeking may be limited)
    const moved = await storage.moveInto(out, 'recordings', name);
    await fsp.unlink(tmp).catch(() => {});
    const size = (await fsp.stat(moved.path)).size;
    const duration = (await media.probeDuration(moved.path)) || Math.round(req.body.durationSec || 0) || null;

    const log = await LiveSessionLog.findOne({ course: course._id, liveId: ls._id }).lean();
    const transcript = (log?.captions || []).map((c) => `${c.name}: ${c.text}`).join('\n').slice(0, 190000);
    const when = new Date(ls.startedAt || ls.scheduledAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const fresh = await Course.findById(course._id);
    fresh.sessions.push({
      name: `Live class: ${ls.title} (${when})`, url: moved.url, kind: 'live-recording', source: 'live', category: 'Live recordings',
      sizeBytes: size, durationSec: duration || undefined, durationMin: duration ? Math.max(1, Math.round(duration / 60)) : undefined, liveSessionId: ls._id,
      transcript: transcript || undefined, transcriptStatus: transcript ? 'ready' : 'none', transcriptSource: transcript ? 'live' : undefined, order: fresh.sessions.length,
    });
    const lesson = fresh.sessions[fresh.sessions.length - 1];
    const fls = fresh.liveSessions.id(ls._id);
    fls.recording = { status: 'ready', bytes: size, seq: fls.recording.seq, lessonId: lesson._id, durationSec: duration || undefined };
    await fresh.save();

    const learners = await Enrollment.find({ course: course._id, status: { $ne: 'blocked' } }).distinct('student');
    notifyMany(learners, { type: 'live', title: 'Class recording is ready', body: `${ls.title} · ${course.name}`, link: `/learn/${course._id}` });
    audit.record(req, 'live.recording', 'Course', course._id, { bytes: size });
    if (!transcript && ai.isConfigured()) transcribe.start(course._id, lesson._id).catch(() => {}); // no captions captured: let AI transcribe the video
    ok(res, { lessonId: lesson._id, url: moved.url, sizeBytes: size, durationSec: duration });
  } catch (e) {
    await Course.updateOne({ _id: course._id, 'liveSessions._id': ls._id }, { $set: { 'liveSessions.$.recording.status': 'failed' } });
    throw e;
  }
}));

router.get('/:id/live/:liveId/recording', params, auth.instructor, asyncHandler(async (req, res) => {
  const { ls } = await load(req);
  const tmp = await fsp.stat(storage.tmpPath(tmpName(ls._id))).catch(() => null);
  ok(res, { recording: ls.recording, partialAvailable: !!tmp && ls.recording.status !== 'ready' });
}));

module.exports = router;
