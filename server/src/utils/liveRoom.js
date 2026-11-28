// Pure, framework-free state machine for one live class. The socket layer only translates its results into emits,
// which keeps every permission rule unit-testable. Each action returns { ok, reason?, events: [{ to, name, payload }] }.
// `to` is 'all', 'others' (all except actor), a socket id, or 'hosts'.

const REACTIONS = ['👍', '👏', '❤️', '😂', '🎉', '😮', '🙌', '🔥'];

class Room {
  constructor({ roomId, courseId, liveId, maxParticipants = 12 }) {
    Object.assign(this, { roomId, courseId, liveId, maxParticipants });
    this.participants = new Map(); // socketId -> participant
    this.settings = { chat: true, share: 'host', micLocked: false, reactions: true };
    this.chat = [];
    this.captions = []; // { name, text, at }
    this.stats = { messages: 0, reactions: 0, hands: 0 };
    this.sharer = null; // socketId currently sharing the screen
    this.ended = false;
    this.startedAt = Date.now();
    this.joinLog = []; // { userId, name, role, joinedAt, leftAt }
    this._rate = new Map();
  }

  isHost(id) { const p = this.participants.get(id); return !!p && (p.isHost || p.isCohost); }
  get(id) { return this.participants.get(id); }
  list() { return [...this.participants.values()].map((p) => this.publicView(p)); }
  publicView(p) { return { id: p.id, userId: p.userId, name: p.name, role: p.role, avatarUrl: p.avatarUrl, mic: p.mic, cam: p.cam, hand: p.hand, sharing: this.sharer === p.id, isHost: p.isHost, isCohost: p.isCohost }; }

  join(id, user, { isHost, avatarUrl } = {}) {
    if (this.ended) return { ok: false, reason: 'ended', events: [] };
    // The same person joining again (second tab / reconnect) replaces the old connection.
    const duplicate = [...this.participants.values()].find((p) => p.userId === String(user._id));
    const events = [];
    if (duplicate) { events.push({ to: duplicate.id, name: 'live:replaced', payload: {} }); this._remove(duplicate.id, events); }
    if (this.participants.size >= this.maxParticipants && !isHost) return { ok: false, reason: 'full', events };
    const p = { id, userId: String(user._id), name: user.fullName || user.name, role: user.role, avatarUrl: avatarUrl || user.avatarUrl || null, isHost: !!isHost, isCohost: false, mic: false, cam: false, hand: false, joinedAt: Date.now() };
    this.participants.set(id, p);
    this.joinLog.push({ userId: p.userId, name: p.name, role: p.role, joinedAt: new Date(), leftAt: null });
    events.push({ to: 'others', name: 'live:peer-joined', payload: this.publicView(p) });
    return { ok: true, participant: p, events };
  }

  _remove(id, events) {
    const p = this.participants.get(id); if (!p) return;
    this.participants.delete(id);
    const log = [...this.joinLog].reverse().find((j) => j.userId === p.userId && !j.leftAt); if (log) log.leftAt = new Date();
    if (this.sharer === id) { this.sharer = null; events.push({ to: 'all', name: 'live:share-stopped', payload: { id } }); }
    events.push({ to: 'all', name: 'live:peer-left', payload: { id } });
  }
  leave(id) { const events = []; this._remove(id, events); return { ok: true, events }; }

  setMedia(id, { mic, cam }) {
    const p = this.get(id); if (!p) return { ok: false, reason: 'not-in-room', events: [] };
    const events = [];
    if (typeof mic === 'boolean') {
      if (mic && this.settings.micLocked && !this.isHost(id)) { events.push({ to: id, name: 'live:force-mute', payload: { reason: 'locked' } }); return { ok: false, reason: 'mic-locked', events }; }
      p.mic = mic;
    }
    if (typeof cam === 'boolean') p.cam = cam;
    events.push({ to: 'all', name: 'live:media', payload: { id, mic: p.mic, cam: p.cam } });
    return { ok: true, events };
  }

  // ----- host powers -----
  _needHost(actor) { return this.isHost(actor) ? null : { ok: false, reason: 'not-host', events: [] }; }
  _target(actor, target) {
    const t = this.get(target);
    if (!t) return { err: { ok: false, reason: 'no-such-participant', events: [] } };
    if (t.isHost && actor !== target) return { err: { ok: false, reason: 'cannot-target-host', events: [] } };
    return { t };
  }

  hostMute(actor, target) { const d = this._needHost(actor); if (d) return d; const { t, err } = this._target(actor, target); if (err) return err; t.mic = false; return { ok: true, events: [{ to: target, name: 'live:force-mute', payload: { reason: 'host' } }, { to: 'all', name: 'live:media', payload: { id: target, mic: false, cam: t.cam } }] }; }
  hostCamOff(actor, target) { const d = this._needHost(actor); if (d) return d; const { t, err } = this._target(actor, target); if (err) return err; t.cam = false; return { ok: true, events: [{ to: target, name: 'live:force-cam-off', payload: {} }, { to: 'all', name: 'live:media', payload: { id: target, mic: t.mic, cam: false } }] }; }
  askUnmute(actor, target) { const d = this._needHost(actor); if (d) return d; const { err } = this._target(actor, target); if (err) return err; return { ok: true, events: [{ to: target, name: 'live:unmute-request', payload: { by: this.get(actor).name } }] }; }
  muteAll(actor, { lock = false } = {}) {
    const d = this._needHost(actor); if (d) return d;
    const events = [];
    this.settings.micLocked = !!lock;
    for (const p of this.participants.values()) if (!p.isHost && !p.isCohost && p.mic) { p.mic = false; events.push({ to: p.id, name: 'live:force-mute', payload: { reason: 'host' } }, { to: 'all', name: 'live:media', payload: { id: p.id, mic: false, cam: p.cam } }); }
    events.push({ to: 'all', name: 'live:settings', payload: this.settings });
    return { ok: true, events };
  }
  kick(actor, target) { const d = this._needHost(actor); if (d) return d; const { err } = this._target(actor, target); if (err) return err; if (actor === target) return { ok: false, reason: 'cannot-kick-self', events: [] }; const events = [{ to: target, name: 'live:kicked', payload: {} }]; this._remove(target, events); return { ok: true, events }; }
  promote(actor, target) { if (!this.get(actor)?.isHost) return { ok: false, reason: 'not-host', events: [] }; const t = this.get(target); if (!t) return { ok: false, reason: 'no-such-participant', events: [] }; t.isCohost = !t.isCohost; return { ok: true, events: [{ to: 'all', name: 'live:roles', payload: { id: target, isCohost: t.isCohost } }] }; }
  setSettings(actor, patch) {
    const d = this._needHost(actor); if (d) return d;
    for (const k of ['chat', 'micLocked', 'reactions']) if (typeof patch[k] === 'boolean') this.settings[k] = patch[k];
    if (['host', 'all'].includes(patch.share)) { this.settings.share = patch.share; if (patch.share === 'host' && this.sharer && !this.isHost(this.sharer)) return this._stopShare(this.sharer, [{ to: 'all', name: 'live:settings', payload: this.settings }]); }
    return { ok: true, events: [{ to: 'all', name: 'live:settings', payload: this.settings }] };
  }

  // ----- hands -----
  raiseHand(id) { const p = this.get(id); if (!p) return { ok: false, events: [] }; if (!p.hand) { p.hand = true; p.handAt = Date.now(); this.stats.hands += 1; } return { ok: true, events: [{ to: 'all', name: 'live:hand', payload: { id, hand: true } }] }; }
  lowerHand(actor, target = actor) { if (target !== actor && !this.isHost(actor)) return { ok: false, reason: 'not-host', events: [] }; const p = this.get(target); if (!p) return { ok: false, events: [] }; p.hand = false; return { ok: true, events: [{ to: 'all', name: 'live:hand', payload: { id: target, hand: false } }] }; }
  lowerAllHands(actor) { const d = this._needHost(actor); if (d) return d; const events = []; for (const p of this.participants.values()) if (p.hand) { p.hand = false; events.push({ to: 'all', name: 'live:hand', payload: { id: p.id, hand: false } }); } return { ok: true, events }; }

  // ----- screen share (one sharer at a time; hosts may take over) -----
  canShare(id) { return this.isHost(id) || this.settings.share === 'all'; }
  startShare(id) {
    if (!this.canShare(id)) return { ok: false, reason: 'share-not-allowed', events: [] };
    const events = [];
    if (this.sharer && this.sharer !== id) {
      if (!this.isHost(id)) return { ok: false, reason: 'someone-sharing', events: [] };
      events.push({ to: this.sharer, name: 'live:force-stop-share', payload: {} }); // host takes over
    }
    this.sharer = id;
    events.push({ to: 'all', name: 'live:share-started', payload: { id } });
    return { ok: true, events };
  }
  _stopShare(id, events = []) { if (this.sharer === id) { this.sharer = null; events.push({ to: 'all', name: 'live:share-stopped', payload: { id } }); } return { ok: true, events }; }
  stopShare(id) { return this._stopShare(id, []); }

  // ----- chat / reactions / captions -----
  _limit(id, key, perSec) { const now = Date.now(); const k = `${id}:${key}`; const arr = (this._rate.get(k) || []).filter((t) => now - t < 1000); if (arr.length >= perSec) return false; arr.push(now); this._rate.set(k, arr); return true; }
  addChat(id, text) {
    const p = this.get(id); if (!p) return { ok: false, reason: 'not-in-room', events: [] };
    if (!this.settings.chat && !this.isHost(id)) return { ok: false, reason: 'chat-disabled', events: [] };
    const clean = String(text || '').trim().slice(0, 500); if (!clean) return { ok: false, reason: 'empty', events: [] };
    if (!this._limit(id, 'chat', 4)) return { ok: false, reason: 'slow-down', events: [] };
    const msg = { id: `${Date.now()}-${this.chat.length}`, from: { id, userId: p.userId, name: p.name, role: p.role, avatarUrl: p.avatarUrl }, text: clean, at: new Date().toISOString() };
    this.chat.push(msg); if (this.chat.length > 300) this.chat.shift(); this.stats.messages += 1;
    return { ok: true, events: [{ to: 'all', name: 'live:chat', payload: msg }] };
  }
  react(id, emoji) {
    const p = this.get(id); if (!p) return { ok: false, events: [] };
    if (!this.settings.reactions && !this.isHost(id)) return { ok: false, reason: 'reactions-disabled', events: [] };
    if (!REACTIONS.includes(emoji)) return { ok: false, reason: 'bad-emoji', events: [] };
    if (!this._limit(id, 'react', 3)) return { ok: false, reason: 'slow-down', events: [] };
    this.stats.reactions += 1;
    return { ok: true, events: [{ to: 'all', name: 'live:reaction', payload: { id, name: p.name, emoji } }] };
  }
  addCaption(id, text) { const p = this.get(id); const clean = String(text || '').trim().slice(0, 400); if (!p || !clean) return { ok: false, events: [] }; this.captions.push({ name: p.name, text: clean, at: new Date().toISOString() }); if (this.captions.length > 6000) this.captions.shift(); return { ok: true, events: [{ to: 'all', name: 'live:caption', payload: { id, name: p.name, text: clean } }] }; }

  end(actor) { const d = this._needHost(actor); if (d) return d; this.ended = true; return { ok: true, events: [{ to: 'all', name: 'live:ended', payload: {} }] }; }

  // Plain-text transcript used for AI summaries (captions interleaved with chat, in time order).
  transcriptText() {
    const lines = this.captions.map((c) => ({ at: c.at, t: `${c.name}: ${c.text}` }));
    return lines.sort((a, b) => a.at.localeCompare(b.at)).map((l) => l.t).join('\n');
  }
}

module.exports = { Room, REACTIONS };
