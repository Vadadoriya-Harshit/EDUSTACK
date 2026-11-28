// Records a live class in the host's browser: composes everyone's video into one canvas (gallery, or screen + filmstrip),
// mixes all audio, and uploads WebM chunks to the server while the class is running.

const W = 1280, H = 720;

// A Worker-driven ticker keeps drawing at full speed even when the host switches to another tab
// (timers and requestAnimationFrame are throttled in background tabs, Worker timers are not).
function makeTicker(ms, fn) {
  try {
    const blob = new Blob([`let t;onmessage=e=>{clearInterval(t);if(e.data)t=setInterval(()=>postMessage(0),e.data)}`], { type: 'text/javascript' });
    const w = new Worker(URL.createObjectURL(blob));
    w.onmessage = fn; w.postMessage(ms);
    return () => { w.postMessage(0); w.terminate(); };
  } catch {
    const t = setInterval(fn, ms);
    return () => clearInterval(t);
  }
}

const roundRect = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };
const initialsOf = (n = '') => n.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';

function drawTile(ctx, t, x, y, w, h, fit) {
  ctx.save(); roundRect(ctx, x, y, w, h, 14); ctx.clip();
  const v = t.video;
  const live = (t.cam || t.sharing) && v && v.readyState >= 2 && v.videoWidth > 0;
  if (live) {
    const s = fit === 'contain' ? Math.min(w / v.videoWidth, h / v.videoHeight) : Math.max(w / v.videoWidth, h / v.videoHeight);
    const dw = v.videoWidth * s, dh = v.videoHeight * s;
    ctx.fillStyle = '#05060f'; ctx.fillRect(x, y, w, h);
    ctx.drawImage(v, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  } else {
    const g = ctx.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, '#1e1b4b'); g.addColorStop(1, '#312e81');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    const r = Math.min(w, h) * 0.22; const cx = x + w / 2, cy = y + h / 2 - 8;
    const ag = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r); ag.addColorStop(0, '#6366f1'); ag.addColorStop(1, '#06b6d4');
    ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `700 ${Math.round(r * 0.9)}px Inter, Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(initialsOf(t.name), cx, cy + 2);
  }
  // name plate
  ctx.fillStyle = 'rgba(0,0,0,.55)'; roundRect(ctx, x + 10, y + h - 38, Math.min(w - 20, 30 + (t.name || '').length * 9), 28, 8); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '600 14px Inter, Arial, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(`${t.sharing ? '🖥 ' : ''}${t.name || ''}`.slice(0, 32), x + 20, y + h - 24);
  if (!t.mic) { ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(x + w - 22, y + 22, 7, 0, Math.PI * 2); ctx.fill(); }
  if (t.speaking) { ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 4; roundRect(ctx, x + 2, y + 2, w - 4, h - 4, 12); ctx.stroke(); }
  ctx.restore();
}

function layout(n) { // best column count for n 16:9 tiles inside 1280x720
  let best = { cols: 1, area: 0 };
  for (let cols = 1; cols <= n; cols += 1) {
    const rows = Math.ceil(n / cols); const tw = (W - 40 - (cols - 1) * 12) / cols; const th = (H - 40 - (rows - 1) * 12) / rows;
    const a = Math.min(tw, th * (16 / 9)) ** 2;
    if (a > best.area) best = { cols, area: a };
  }
  return best.cols;
}

export class ChunkUploader {
  constructor(post) { this.post = post; this.q = []; this.seq = 0; this.busy = false; this.bytes = 0; this.failed = false; this.waiters = []; }
  push(blob) { if (!blob.size) return; this.q.push(blob); this._run(); }
  async _run() {
    if (this.busy) return; this.busy = true;
    while (this.q.length) {
      const blob = this.q[0]; let ok = false;
      for (let attempt = 0; attempt < 6 && !ok; attempt += 1) {
        try { await this.post(blob, this.seq); ok = true; }
        catch (e) {
          if (e.status === 409 && e.expected > this.seq) { this.seq = e.expected; ok = true; break; } // server already has it
          await new Promise((r) => setTimeout(r, Math.min(1000 * 2 ** attempt, 15000)));
        }
      }
      if (!ok) { this.failed = true; this.q = []; break; }
      this.q.shift(); this.seq += 1; this.bytes += blob.size;
    }
    this.busy = false;
    this.waiters.splice(0).forEach((r) => r());
  }
  drain() { return this.q.length || this.busy ? new Promise((r) => this.waiters.push(r)) : Promise.resolve(); }
}

export class ClassRecorder {
  constructor({ getTiles, uploadChunk, audioContext }) {
    this.getTiles = getTiles; this.ac = audioContext;
    this.canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
    this.ctx = this.canvas.getContext('2d');
    this.dest = this.ac.createMediaStreamDestination();
    this.sources = new Map();
    this.uploader = new ChunkUploader(uploadChunk);
    this.startedAt = 0; this.recorder = null;
  }
  addAudio(id, stream) {
    this.removeAudio(id);
    if (!stream || !stream.getAudioTracks().length) return;
    try { const src = this.ac.createMediaStreamSource(stream); src.connect(this.dest); this.sources.set(id, src); } catch { /* stream not ready */ }
  }
  removeAudio(id) { const s = this.sources.get(id); if (s) { try { s.disconnect(); } catch { /* already gone */ } this.sources.delete(id); } }

  draw() {
    const { ctx } = this;
    ctx.fillStyle = '#0b0c1a'; ctx.fillRect(0, 0, W, H);
    const tiles = this.getTiles();
    if (!tiles.length) return;
    const share = tiles.find((t) => t.sharing);
    if (share) {
      const others = tiles.filter((t) => t !== share).slice(0, 5);
      const mainW = others.length ? Math.round(W * 0.76) : W - 40;
      drawTile(ctx, share, 20, 20, mainW - (others.length ? 0 : 0), H - 40, 'contain');
      const sx = 20 + mainW + 12, sw = W - sx - 20, sh = (H - 40 - (others.length - 1) * 10) / Math.max(others.length, 1);
      others.forEach((t, i) => drawTile(ctx, t, sx, 20 + i * (sh + 10), sw, Math.min(sh, sw * 0.5625), 'cover'));
      return;
    }
    const cols = layout(tiles.length), rows = Math.ceil(tiles.length / cols);
    const tw = (W - 40 - (cols - 1) * 12) / cols, th = (H - 40 - (rows - 1) * 12) / rows;
    tiles.forEach((t, i) => {
      const r = Math.floor(i / cols), c = i % cols;
      const inRow = r === rows - 1 ? tiles.length - r * cols : cols; // centre the last row
      const offset = r === rows - 1 ? ((cols - inRow) * (tw + 12)) / 2 : 0;
      drawTile(ctx, t, 20 + offset + c * (tw + 12), 20 + r * (th + 12), tw, th, 'cover');
    });
  }

  start(localMicStream) {
    if (localMicStream) this.addAudio('local', localMicStream);
    this.stopTicker = makeTicker(1000 / 12, () => this.draw());
    this.draw();
    const stream = new MediaStream([...this.canvas.captureStream(12).getVideoTracks(), ...this.dest.stream.getAudioTracks()]);
    // VP8 first: far lighter on the host's CPU than VP9, which matters while the host is also presenting.
    const types = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm'];
    const mimeType = types.find((t) => MediaRecorder.isTypeSupported(t));
    this.recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1_400_000, audioBitsPerSecond: 96_000 });
    this.recorder.ondataavailable = (e) => e.data && e.data.size && this.uploader.push(e.data);
    this.recorder.start(6_000); // 6s chunks stay safely below serverless payload limits
    this.startedAt = Date.now();
  }
  get seconds() { return this.startedAt ? Math.round((Date.now() - this.startedAt) / 1000) : 0; }

  // Stops recording and resolves when every chunk has reached the server.
  async stop() {
    if (this.recorder && this.recorder.state !== 'inactive') {
      await new Promise((resolve) => { this.recorder.onstop = resolve; this.recorder.stop(); });
    }
    this.stopTicker?.();
    await this.uploader.drain();
    return { seconds: this.seconds, ok: !this.uploader.failed, bytes: this.uploader.bytes };
  }
}
