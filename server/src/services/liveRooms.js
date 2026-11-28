// Registry of active live rooms + persistence of what happened in them.
const { Room } = require('../utils/liveRoom');
const Course = require('../models/Course');
const LiveSessionLog = require('../models/LiveSessionLog');
const config = require('../config/env');

const rooms = new Map(); // roomId -> Room
let io = null;
const setIo = (i) => { io = i; };
const get = (roomId) => rooms.get(roomId);
const channel = (roomId) => `live:${roomId}`;

function getOrCreate({ roomId, courseId, liveId }) {
  if (!rooms.has(roomId)) rooms.set(roomId, new Room({ roomId, courseId: String(courseId), liveId: String(liveId), maxParticipants: config.live.maxParticipants }));
  return rooms.get(roomId);
}

// Translates a Room result into Socket.IO emits.
function dispatch(room, actorSocketId, result) {
  if (!io) return;
  for (const e of result.events || []) {
    if (e.to === 'all') io.to(channel(room.roomId)).emit(e.name, e.payload);
    else if (e.to === 'others') io.to(channel(room.roomId)).except(actorSocketId).emit(e.name, e.payload);
    else if (e.to === 'hosts') [...room.participants.values()].filter((p) => p.isHost || p.isCohost).forEach((p) => io.to(p.id).emit(e.name, e.payload));
    else io.to(e.to).emit(e.name, e.payload);
  }
}

// Saves attendance, chat and captions. Safe to call several times: it drains the room's buffers each time.
async function persist(room, { ended = false } = {}) {
  const participants = room.joinLog.splice(0).map((j) => ({ ...j, leftAt: j.leftAt || (ended ? new Date() : null) }));
  const chat = room.chat.map((m) => ({ name: m.from.name, role: m.from.role, text: m.text, at: new Date(m.at) }));
  const captions = room.captions.splice(0);
  try {
    await LiveSessionLog.findOneAndUpdate(
      { course: room.courseId, liveId: room.liveId },
      { $setOnInsert: { startedAt: new Date(room.startedAt) }, $set: { endedAt: ended ? new Date() : undefined, stats: room.stats },
        $push: { participants: { $each: participants }, ...(chat.length ? { chat: { $each: chat, $slice: -600 } } : {}), ...(captions.length ? { captions: { $each: captions, $slice: -6000 } } : {}) } },
      { upsert: true }
    );
    if (chat.length) room.chat = [];
  } catch (e) { console.error('[live] persist failed', e.message); }
}

async function endClass(room, actorSocketId) {
  const result = room.end(actorSocketId);
  if (!result.ok) return result;
  dispatch(room, actorSocketId, result);
  await Course.updateOne({ _id: room.courseId, 'liveSessions._id': room.liveId }, { $set: { 'liveSessions.$.status': 'ended', 'liveSessions.$.endedAt': new Date() } });
  await persist(room, { ended: true });
  setTimeout(() => rooms.delete(room.roomId), 15000).unref();
  return result;
}

// Used by the REST "end" endpoint so the room closes even if the host's socket is gone.
async function endByRest(roomId) {
  const room = rooms.get(roomId);
  if (!room) return false;
  room.ended = true;
  io?.to(channel(roomId)).emit('live:ended', {});
  await persist(room, { ended: true });
  setTimeout(() => rooms.delete(roomId), 15000).unref();
  return true;
}

const stats = () => ({ rooms: rooms.size, participants: [...rooms.values()].reduce((n, r) => n + r.participants.size, 0) });

module.exports = { setIo, get, getOrCreate, dispatch, persist, endClass, endByRest, stats, channel };
