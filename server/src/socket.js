const { Server } = require('socket.io');
const config = require('./config/env');
const { connectDB } = require('./config/db');
const Message = require('./models/Message');
const Course = require('./models/Course');
const Enrollment = require('./models/Enrollment');
const { resolveUser } = require('./middleware/auth');
const live = require('./services/liveRooms');

const parseCookies = (h = '') => Object.fromEntries(h.split(';').map((c) => c.trim().split('=')).filter((p) => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));

function attachSocket(httpServer) {
  const io = new Server(httpServer, { cors: { origin: config.clientOrigins, credentials: true }, maxHttpBufferSize: 1e6 });
  live.setIo(io);

  // Same httpOnly cookie as REST. Membership is re-checked on every join.
  io.use(async (socket, next) => {
    try {
      await connectDB();
      const req = { headers: socket.handshake.headers, cookies: parseCookies(socket.handshake.headers.cookie), method: 'GET', get: () => undefined };
      const user = await resolveUser(req);
      if (!user) return next(new Error('unauthorized'));
      socket.data.user = user;
      next();
    } catch { next(new Error('unauthorized')); }
  });

  async function access(user, courseId) {
    const course = await Course.findById(courseId).select('instructor').lean();
    if (!course) return { ok: false };
    const manager = user.role === 'admin' || String(course.instructor) === String(user._id);
    if (manager) return { ok: true, manager: true };
    const e = await Enrollment.findOne({ course: courseId, student: user._id }).lean();
    return { ok: !!e && e.status !== 'blocked', manager: false };
  }

  io.on('connection', (socket) => {
    const user = socket.data.user;
    const roomOf = () => (socket.data.roomId ? live.get(socket.data.roomId) : null);
    const act = (fn) => (...args) => { const room = roomOf(); if (!room) return; const ack = typeof args[args.length - 1] === 'function' ? args.pop() : null; const res = fn(room, ...args); if (res) { live.dispatch(room, socket.id, res); ack?.({ ok: res.ok, reason: res.reason }); } };

    /* ---------- course community chat ---------- */
    socket.on('course:join', async (courseId, ack) => {
      const a = await access(user, courseId);
      if (!a.ok) return ack?.({ ok: false });
      socket.join(`course:${courseId}`);
      ack?.({ ok: true });
    });
    socket.on('chat:send', async ({ courseId, text, channel = 'community', recipient = null }, ack) => {
      try {
        const clean = String(text || '').trim().slice(0, 2000);
        if (!clean || !(await access(user, courseId)).ok) return ack?.({ ok: false });
        const msg = await Message.create({ course: courseId, sender: user._id, senderName: user.fullName, senderRole: user.role, recipient: channel === 'personal' ? recipient : null, channel, text: clean });
        io.to(`course:${courseId}`).emit('chat:message', msg);
        ack?.({ ok: true });
      } catch { ack?.({ ok: false }); }
    });

    /* ---------- live class ---------- */
    socket.on('live:join', async ({ roomId, courseId }, ack) => {
      try {
        const a = await access(user, courseId);
        if (!a.ok) return ack?.({ ok: false, reason: 'forbidden' });
        const course = await Course.findOne({ _id: courseId, 'liveSessions.roomId': roomId }).select('liveSessions').lean();
        const ls = course?.liveSessions.find((l) => l.roomId === roomId);
        if (!ls) return ack?.({ ok: false, reason: 'not-found' });
        if (ls.status !== 'live') return ack?.({ ok: false, reason: ls.status === 'ended' ? 'ended' : 'not-started' });
        const room = live.getOrCreate({ roomId, courseId, liveId: ls._id });
        const res = room.join(socket.id, user, { isHost: a.manager });
        if (!res.ok) return ack?.({ ok: false, reason: res.reason });
        socket.data.roomId = roomId;
        socket.join(live.channel(roomId));
        live.dispatch(room, socket.id, res);
        ack?.({
          ok: true, you: room.publicView(res.participant), participants: room.list().filter((p) => p.id !== socket.id), settings: room.settings,
          chat: room.chat.slice(-60), sharer: room.sharer, max: room.maxParticipants, liveId: String(ls._id),
        });
      } catch (e) { console.error('[live:join]', e.message); ack?.({ ok: false, reason: 'error' }); }
    });

    socket.on('live:media', act((room, m) => room.setMedia(socket.id, m || {})));
    socket.on('live:hand', act((room, { raise }) => (raise ? room.raiseHand(socket.id) : room.lowerHand(socket.id))));
    socket.on('live:chat', act((room, { text }) => room.addChat(socket.id, text)));
    socket.on('live:react', act((room, { emoji }) => room.react(socket.id, emoji)));
    socket.on('live:caption', act((room, { text }) => room.addCaption(socket.id, text)));
    socket.on('live:share', act((room, { start }) => (start ? room.startShare(socket.id) : room.stopShare(socket.id))));
    socket.on('live:host', act((room, { action, target, lock, settings }) => {
      switch (action) {
        case 'mute': return room.hostMute(socket.id, target);
        case 'cam-off': return room.hostCamOff(socket.id, target);
        case 'ask-unmute': return room.askUnmute(socket.id, target);
        case 'mute-all': return room.muteAll(socket.id, { lock });
        case 'kick': return room.kick(socket.id, target);
        case 'promote': return room.promote(socket.id, target);
        case 'lower-hand': return room.lowerHand(socket.id, target);
        case 'lower-all': return room.lowerAllHands(socket.id);
        case 'settings': return room.setSettings(socket.id, settings || {});
        default: return { ok: false, reason: 'unknown-action', events: [] };
      }
    }));
    socket.on('live:end', async (_p, ack) => {
      const room = roomOf(); if (!room) return ack?.({ ok: false });
      const r = await live.endClass(room, socket.id);
      ack?.({ ok: r.ok, reason: r.reason });
    });

    // WebRTC signalling: relay only between two members of the same room.
    ['offer', 'answer', 'ice'].forEach((evt) => socket.on(`live:${evt}`, ({ to, data }) => {
      const room = roomOf();
      if (room && room.get(to)) io.to(to).emit(`live:${evt}`, { from: socket.id, data });
    }));

    socket.on('disconnect', () => {
      const room = roomOf(); if (!room) return;
      const res = room.leave(socket.id);
      live.dispatch(room, socket.id, res);
      if (room.participants.size === 0 && !room.ended) live.persist(room);
    });
  });
  return io;
}

module.exports = { attachSocket };
