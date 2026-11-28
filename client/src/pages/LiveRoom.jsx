import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  LuMic, LuMicOff, LuVideo, LuVideoOff, LuMonitorUp, LuMonitorOff, LuHand, LuSmile, LuMessageSquare, LuUsers, LuPhoneOff, LuLayoutGrid, LuPresentation, LuMaximize, LuCaptions, LuSettings2, LuSquare, LuCircleAlert, LuLoader,
} from 'react-icons/lu';
import { api } from '../lib/api';
import { ClassRecorder } from '../lib/recorder';
import { useAuth, useConfirm, useToast } from '../lib/contexts';
import { useAsync } from '../lib/hooks';
import { Link, useNavigate } from '../lib/router';
import { Button, ErrorState, Skeleton, cx } from '../components/ui';
import { ChatPanel, ControlsPanel, PeoplePanel, REACTIONS, ReactionLayer, Tile, BigAvatar } from '../components/live';

// STUN works on most home/office networks. For mobile data and strict firewalls add a TURN relay (see docs/DEPLOYMENT.md):
// VITE_ICE_SERVERS='[{"urls":"turn:turn.example.com:3478","username":"u","credential":"p"}]'
let extraIce = []; try { extraIce = JSON.parse(import.meta.env.VITE_ICE_SERVERS || '[]'); } catch { /* invalid JSON: ignore */ }
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, ...extraIce] };
const BASE = import.meta.env.VITE_API_URL || undefined;
const REASONS = { 'share-not-allowed': 'The host has not allowed screen sharing.', 'someone-sharing': 'Someone else is presenting right now.', 'mic-locked': 'The host has locked microphones. Raise your hand to ask.', 'chat-disabled': 'Chat is turned off.', 'slow-down': 'Slow down a little.', full: 'This class is full.', ended: 'This class has ended.', 'not-started': 'The class has not started yet.' };

// A black canvas track stands in when the person has no camera, so the video sender always exists
// (needed for screen sharing and for a stable connection).
function dummyVideoTrack() {
  const c = Object.assign(document.createElement('canvas'), { width: 320, height: 180 });
  c.getContext('2d').fillRect(0, 0, 320, 180);
  return c.captureStream(1).getVideoTracks()[0];
}

const fmtClock = (s) => `${Math.floor(s / 3600) ? `${Math.floor(s / 3600)}:` : ''}${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/* ---------------------------------------------------------------- Lobby */
function Lobby({ live, courseName, isManager, user, streamRef, onJoin }) {
  const [stream, setStream] = useState(null);
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [devices, setDevices] = useState({ cams: [], mics: [] });
  const [ids, setIds] = useState({ cam: '', mic: '' });
  const [denied, setDenied] = useState(false);
  const [level, setLevel] = useState(0);
  const [record, setRecord] = useState(true);
  const [captions, setCaptions] = useState(isManager);
  const vid = useRef();

  const acquire = useCallback(async (camId, micId) => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    let s = null;
    const tries = [{ video: camId ? { deviceId: { exact: camId } } : true, audio: micId ? { deviceId: { exact: micId }, echoCancellation: true, noiseSuppression: true } : { echoCancellation: true, noiseSuppression: true } }, { video: false, audio: true }, { video: true, audio: false }];
    for (const c of tries) { try { s = await navigator.mediaDevices.getUserMedia(c); break; } catch { /* try next */ } }
    streamRef.current = s; setStream(s); setDenied(!s);
    if (s) { const d = await navigator.mediaDevices.enumerateDevices(); setDevices({ cams: d.filter((x) => x.kind === 'videoinput'), mics: d.filter((x) => x.kind === 'audioinput') }); }
  }, [streamRef]);

  useEffect(() => { acquire('', ''); }, [acquire]);
  useEffect(() => { if (vid.current && stream) vid.current.srcObject = stream; }, [stream]);
  useEffect(() => { stream?.getAudioTracks().forEach((t) => { t.enabled = mic; }); }, [mic, stream]);
  useEffect(() => { stream?.getVideoTracks().forEach((t) => { t.enabled = cam; }); }, [cam, stream]);
  useEffect(() => { // microphone level meter
    if (!stream || !stream.getAudioTracks().length) return undefined;
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const an = ac.createAnalyser(); an.fftSize = 256; ac.createMediaStreamSource(stream).connect(an);
    const data = new Uint8Array(an.frequencyBinCount);
    const t = setInterval(() => { an.getByteFrequencyData(data); setLevel(Math.min(100, (data.reduce((a, b) => a + b, 0) / data.length) * 2.2)); }, 120);
    return () => { clearInterval(t); ac.close().catch(() => {}); };
  }, [stream]);

  const hasCam = !!stream?.getVideoTracks().length;
  const notLive = live && live.status !== 'live';
  return (
    <div className="lobby">
      <div className="lobby-card">
        <div>
          <div className="tile" style={{ aspectRatio: '16/10' }}>
            <video ref={vid} autoPlay playsInline muted style={{ transform: 'scaleX(-1)', opacity: hasCam && cam ? 1 : 0 }} />
            {!(hasCam && cam) && <BigAvatar name={user.fullName} src={user.avatarUrl} />}
            <div className="tile-name">{mic ? <LuMic /> : <LuMicOff className="off" />}<span>{user.fullName}</span></div>
          </div>
          <div className="row gap center mt">
            <button className={cx('ctl', !mic && 'off')} onClick={() => setMic((m) => !m)} disabled={!stream?.getAudioTracks().length}>{mic ? <LuMic /> : <LuMicOff />}<span>{mic ? 'Mic on' : 'Mic off'}</span></button>
            <button className={cx('ctl', !cam && 'off')} onClick={() => setCam((c) => !c)} disabled={!hasCam}>{cam && hasCam ? <LuVideo /> : <LuVideoOff />}<span>{cam && hasCam ? 'Camera on' : 'Camera off'}</span></button>
          </div>
          <div className="meter mt" aria-label="Microphone level"><i style={{ width: `${level}%` }} /></div>
          {denied && <p className="small mt" style={{ color: '#fbbf24' }}><LuCircleAlert style={{ verticalAlign: -2 }} /> Camera/microphone are blocked. You can still join and watch, or allow access from the lock icon in the address bar and refresh.</p>}
        </div>
        <div className="col" style={{ gap: 14 }}>
          <div><div className="tiny" style={{ opacity: .6, letterSpacing: '.1em' }}>LIVE CLASS</div><h2 style={{ margin: '4px 0', color: '#fff' }}>{live?.title || 'Live class'}</h2><span style={{ opacity: .7 }} className="small">{courseName}</span></div>
          {devices.cams.length > 1 && <label className="small">Camera<select value={ids.cam} onChange={(e) => { setIds({ ...ids, cam: e.target.value }); acquire(e.target.value, ids.mic); }}>{devices.cams.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Camera ${i + 1}`}</option>)}</select></label>}
          {devices.mics.length > 1 && <label className="small">Microphone<select value={ids.mic} onChange={(e) => { setIds({ ...ids, mic: e.target.value }); acquire(ids.cam, e.target.value); }}>{devices.mics.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Microphone ${i + 1}`}</option>)}</select></label>}
          {isManager && <label className="row gap-sm small"><input type="checkbox" checked={record} onChange={(e) => setRecord(e.target.checked)} /> <span><b>Record this class</b><div className="tiny" style={{ opacity: .6 }}>Saved to Lessons automatically when you end the class. Keep this tab open.</div></span></label>}
          <label className="row gap-sm small"><input type="checkbox" checked={captions} onChange={(e) => setCaptions(e.target.checked)} /> <span><b>Live captions from my voice</b><div className="tiny" style={{ opacity: .6 }}>Uses your browser's speech service (Chrome/Edge). Captions also feed the AI summary.</div></span></label>
          {notLive ? (
            <div className="card" style={{ background: 'rgba(255,255,255,.06)', border: 0 }}>{live.status === 'ended' ? 'This class has ended.' : isManager ? 'Start the class from the course page, then come back.' : 'The host has not started this class yet. Please wait.'}
              <div className="mt"><Link className="btn btn-ghost btn-sm" to={isManager ? `/instructor/courses/${live.courseId || ''}` : '/my-courses'}>Back</Link></div></div>
          ) : <Button size="lg" onClick={() => onJoin({ mic: mic && !!stream?.getAudioTracks().length, cam: cam && hasCam, record: isManager && record, captions })}>Join class</Button>}
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- Room */
function Room({ courseId, liveId, user, isManager, title, localStream, initial, opts, onClosed }) {
  const toast = useToast();
  const confirm = useConfirm();
  const nav = useNavigate();
  const sock = useRef(null), pcs = useRef({}), cands = useRef({}), cam = useRef(null), screen = useRef(null), videoEls = useRef(new Map());
  const acRef = useRef(null), analysers = useRef(new Map()), recRef = useRef(null), ending = useRef(false), joinedAt = useRef(Date.now());
  const [me, setMe] = useState({ id: null, name: user.fullName, avatarUrl: user.avatarUrl, role: user.role, isHost: isManager, isCohost: false, mic: initial.mic, cam: initial.cam, hand: false, sharing: false });
  const [peers, setPeers] = useState({});
  const [settings, setSettings] = useState({ chat: true, share: 'host', micLocked: false, reactions: true });
  const [chat, setChat] = useState([]);
  const [panel, setPanel] = useState(null);
  const [unread, setUnread] = useState(0);
  const [view, setView] = useState('gallery');
  const [pinned, setPinned] = useState(null);
  const [reactions, setReactions] = useState([]);
  const [pop, setPop] = useState(false);
  const [ccOn, setCcOn] = useState(true);
  const [caption, setCaption] = useState(null);
  const [speaking, setSpeaking] = useState({});
  const [status, setStatus] = useState('connecting');
  const [prompt, setPrompt] = useState(null);
  const [rec, setRec] = useState({ on: false, secs: 0 });
  const [clock, setClock] = useState(0);
  const [saving, setSaving] = useState(null);
  const meRef = useRef(me), peersRef = useRef(peers), setRef = useRef(settings), speakRef = useRef(speaking);
  meRef.current = me; peersRef.current = peers; setRef.current = settings; speakRef.current = speaking;
  const isHostish = me.isHost || me.isCohost;
  const emit = (name, payload, cb) => sock.current?.emit(name, payload, cb);

  const patchPeer = useCallback((id, patch) => setPeers((p) => (p[id] ? { ...p, [id]: { ...p[id], ...patch } } : p)), []);
  const setVideoEl = useCallback((id, el) => { if (el) videoEls.current.set(id, el); else videoEls.current.delete(id); }, []);
  const camTrack = () => cam.current;

  /* ---- speaking detection (also drives the spotlight) ---- */
  const watchAudio = useCallback((id, stream) => {
    if (!acRef.current || !stream?.getAudioTracks().length) return;
    try { const an = acRef.current.createAnalyser(); an.fftSize = 256; acRef.current.createMediaStreamSource(stream).connect(an); analysers.current.set(id, { an, data: new Uint8Array(an.frequencyBinCount) }); } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    const t = setInterval(() => {
      const next = {};
      analysers.current.forEach(({ an, data }, id) => { an.getByteFrequencyData(data); const lvl = data.reduce((a, b) => a + b, 0) / data.length; const mic = id === 'me' ? meRef.current.mic : peersRef.current[id]?.mic; if (lvl > 14 && mic) next[id] = true; });
      if (JSON.stringify(next) !== JSON.stringify(speakRef.current)) setSpeaking(next);
    }, 250);
    return () => clearInterval(t);
  }, []);

  /* ---- WebRTC mesh ---- */
  const closePc = useCallback((id) => { pcs.current[id]?.close(); delete pcs.current[id]; delete cands.current[id]; analysers.current.delete(id); recRef.current?.removeAudio(id); }, []);
  const makePc = useCallback((id) => {
    const pc = new RTCPeerConnection(ICE); pcs.current[id] = pc; cands.current[id] = [];
    pc.onicecandidate = (e) => e.candidate && emit('live:ice', { to: id, data: e.candidate });
    pc.ontrack = (e) => { const stream = e.streams[0] || new MediaStream([e.track]); setPeers((p) => (p[id] ? { ...p, [id]: { ...p[id], stream } } : p)); if (e.track.kind === 'audio') { watchAudio(id, stream); recRef.current?.addAudio(id, stream); } };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') pc.restartIce?.(); };
    return pc;
  }, [watchAudio]); // eslint-disable-line react-hooks/exhaustive-deps
  const attachLocal = (pc) => localStream.current && [...localStream.current.getTracks()].forEach((t) => pc.addTrack(t, localStream.current));
  const flushCands = async (id) => { const pc = pcs.current[id]; for (const c of cands.current[id] || []) await pc.addIceCandidate(c).catch(() => {}); cands.current[id] = []; };
  const replaceVideo = (track) => Object.values(pcs.current).forEach((pc) => pc.getSenders().find((s) => s.track?.kind === 'video')?.replaceTrack(track).catch(() => {}));

  /* ---- joining ---- */
  const started = useRef(false), disposeRef = useRef(null), teardown = useRef(null);
  const init = () => {
    let dead = false; const timers = [];
    (async () => {
      try {
        const joined = await api.post(`/courses/${courseId}/live/${liveId}/join`);
        const s = localStream.current || new MediaStream();
        let vt = s.getVideoTracks()[0];
        if (!vt) { vt = dummyVideoTrack(); s.addTrack(vt); }
        cam.current = vt; vt.enabled = initial.cam && !!localStream.current?.getVideoTracks().length;
        s.getAudioTracks().forEach((t) => { t.enabled = initial.mic; }); localStream.current = s;
        acRef.current = new (window.AudioContext || window.webkitAudioContext)(); acRef.current.resume?.();
        watchAudio('me', s);

        const { io } = await import('socket.io-client');
        if (dead) return;
        const io1 = io(BASE, { withCredentials: true }); sock.current = io1;

        const join = () => io1.emit('live:join', { roomId: joined.roomId, courseId }, async (r) => {
          if (!r?.ok) { toast.error(REASONS[r?.reason] || 'Could not join the class'); return onClosed({ reason: r?.reason || 'error' }); }
          Object.keys(pcs.current).forEach(closePc);
          setStatus('live'); setSettings(r.settings); setChat(r.chat || []); setMe((m) => ({ ...m, ...r.you }));
          setPeers(Object.fromEntries(r.participants.map((p) => [p.id, { ...p, stream: null }])));
          io1.emit('live:media', { mic: initial.mic, cam: initial.cam && vt.enabled });
          for (const p of r.participants) { // we are the newcomer: offer to everyone already inside
            const pc = makePc(p.id); attachLocal(pc);
            await pc.setLocalDescription(await pc.createOffer());
            io1.emit('live:offer', { to: p.id, data: pc.localDescription });
          }
          if (opts.record && isManager && !recRef.current) {
            try {
              const R = new ClassRecorder({ audioContext: acRef.current, uploadChunk: (blob, seq) => api.postBinary(`/courses/${courseId}/live/${liveId}/recording/chunk`, blob, { seq }),
                getTiles: () => {
                  const mine = meRef.current; const out = [{ name: mine.name, cam: mine.cam, mic: mine.mic, sharing: mine.sharing, speaking: !!speakRef.current.me, video: videoEls.current.get(mine.id || 'me') }];
                  Object.values(peersRef.current).forEach((p) => out.push({ name: p.name, cam: p.cam, mic: p.mic, sharing: p.sharing, speaking: !!speakRef.current[p.id], video: videoEls.current.get(p.id) }));
                  return out;
                } });
              R.start(s); recRef.current = R; setRec({ on: true, secs: 0 });
              Object.entries(peersRef.current).forEach(([id, p]) => p.stream && R.addAudio(id, p.stream));
            } catch (e) { toast.error('Recording could not start in this browser.'); }
          }
        });
        io1.on('connect', () => { setStatus('connecting'); join(); });
        io1.on('disconnect', () => setStatus('reconnecting'));

        io1.on('live:peer-joined', (p) => setPeers((x) => ({ ...x, [p.id]: { ...p, stream: null } })));
        io1.on('live:peer-left', ({ id }) => { closePc(id); setPeers((x) => { const n = { ...x }; delete n[id]; return n; }); setPinned((v) => (v === id ? null : v)); });
        io1.on('live:media', ({ id, mic, cam: c }) => (id === meRef.current.id ? setMe((m) => ({ ...m, mic, cam: c })) : patchPeer(id, { mic, cam: c })));
        io1.on('live:hand', ({ id, hand }) => (id === meRef.current.id ? setMe((m) => ({ ...m, hand })) : patchPeer(id, { hand })));
        io1.on('live:roles', ({ id, isCohost }) => (id === meRef.current.id ? setMe((m) => ({ ...m, isCohost })) : patchPeer(id, { isCohost })));
        io1.on('live:settings', setSettings);
        io1.on('live:share-started', ({ id }) => { if (id === meRef.current.id) setMe((m) => ({ ...m, sharing: true })); else patchPeer(id, { sharing: true }); setView('speaker'); });
        io1.on('live:share-stopped', ({ id }) => { if (id === meRef.current.id) setMe((m) => ({ ...m, sharing: false })); else patchPeer(id, { sharing: false }); });
        io1.on('live:chat', (m) => { setChat((c) => [...c.slice(-200), m]); setUnread((u) => (panelRef.current === 'chat' || m.from.id === meRef.current.id ? u : u + 1)); });
        io1.on('live:reaction', ({ emoji, name }) => { const id = `${Date.now()}${Math.random()}`; setReactions((r) => [...r.slice(-12), { id, emoji, name, x: 8 + Math.random() * 80 }]); timers.push(setTimeout(() => setReactions((r) => r.filter((x) => x.id !== id)), 3300)); });
        io1.on('live:caption', (c) => { setCaption(c); timers.push(setTimeout(() => setCaption((x) => (x === c ? null : x)), 6500)); });

        io1.on('live:offer', async ({ from, data }) => {
          const pc = pcs.current[from] || makePc(from);
          await pc.setRemoteDescription(data); attachLocal(pc); await flushCands(from);
          await pc.setLocalDescription(await pc.createAnswer());
          io1.emit('live:answer', { to: from, data: pc.localDescription });
        });
        io1.on('live:answer', async ({ from, data }) => { await pcs.current[from]?.setRemoteDescription(data).catch(() => {}); await flushCands(from); });
        io1.on('live:ice', async ({ from, data }) => { const pc = pcs.current[from]; if (!pc) return; if (pc.remoteDescription) pc.addIceCandidate(data).catch(() => {}); else (cands.current[from] ||= []).push(data); });

        // host powers applied to me
        io1.on('live:force-mute', ({ reason }) => { localStream.current?.getAudioTracks().forEach((t) => { t.enabled = false; }); setMe((m) => ({ ...m, mic: false })); io1.emit('live:media', { mic: false, cam: meRef.current.cam }); toast.info(reason === 'locked' ? REASONS['mic-locked'] : 'The host muted your microphone'); });
        io1.on('live:force-cam-off', () => { if (cam.current) cam.current.enabled = false; setMe((m) => ({ ...m, cam: false })); io1.emit('live:media', { mic: meRef.current.mic, cam: false }); toast.info('The host turned your camera off'); });
        io1.on('live:unmute-request', ({ by }) => setPrompt({ by }));
        io1.on('live:force-stop-share', () => stopShare(false)); // eslint-disable-line no-use-before-define
        io1.on('live:kicked', () => onClosed({ reason: 'kicked' }));
        io1.on('live:replaced', () => onClosed({ reason: 'replaced' }));
        io1.on('live:ended', () => { if (!ending.current) onClosed({ reason: 'ended' }); });
      } catch (e) { toast.error(e); onClosed({ reason: 'error' }); }
    })();
    const tick = setInterval(() => { setClock(Math.floor((Date.now() - joinedAt.current) / 1000)); if (recRef.current) setRec({ on: true, secs: recRef.current.seconds }); }, 1000);
    const warn = (e) => { if (recRef.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => {
      dead = true; clearInterval(tick); timers.forEach(clearTimeout); window.removeEventListener('beforeunload', warn);
      Object.keys(pcs.current).forEach((id) => pcs.current[id].close());
      screen.current?.getTracks().forEach((t) => t.stop()); localStream.current?.getTracks().forEach((t) => t.stop());
      sock.current?.disconnect(); acRef.current?.close().catch(() => {});
    };
  };
  // React StrictMode (dev) mounts, unmounts and remounts effects immediately. Starting once and deferring the
  // teardown by a tick means a simulated unmount never kills the camera, while a real unmount still cleans up.
  useEffect(() => {
    clearTimeout(teardown.current);
    if (!started.current) { started.current = true; disposeRef.current = init(); }
    return () => { teardown.current = setTimeout(() => disposeRef.current?.(), 0); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const panelRef = useRef(panel); panelRef.current = panel;

  /* ---- live captions (browser speech recognition; each person transcribes their own voice) ---- */
  useEffect(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!opts.captions || !SR || !me.mic || status !== 'live') return undefined;
    let run = true; let fails = 0; const r = new SR(); r.continuous = true; r.interimResults = false; r.lang = navigator.language || 'en-US';
    r.onresult = (e) => { fails = 0; for (let i = e.resultIndex; i < e.results.length; i += 1) if (e.results[i].isFinal) { const t = e.results[i][0].transcript.trim(); if (t) emit('live:caption', { text: t }); } };
    // Restart after normal pauses, but give up after repeated errors (no network, blocked, unsupported) instead of looping.
    r.onerror = (e) => { if (['not-allowed', 'service-not-allowed', 'audio-capture'].includes(e.error)) run = false; else fails += 1; };
    r.onend = () => { if (run && fails < 4) setTimeout(() => { try { r.start(); } catch { /* already started */ } }, fails ? 1500 : 250); };
    try { r.start(); } catch { /* ignore */ }
    return () => { run = false; try { r.stop(); } catch { /* ignore */ } };
  }, [me.mic, status]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- controls ---- */
  const toggleMic = () => {
    const next = !me.mic;
    if (next && settings.micLocked && !isHostish) return toast.info(REASONS['mic-locked']);
    if (!localStream.current?.getAudioTracks().length) return toast.info('No microphone found');
    localStream.current.getAudioTracks().forEach((t) => { t.enabled = next; });
    setMe((m) => ({ ...m, mic: next })); emit('live:media', { mic: next, cam: me.cam });
  };
  const toggleCam = () => {
    const next = !me.cam;
    if (next && !opts.hasCamera) return toast.info('No camera found');
    if (cam.current) cam.current.enabled = next;
    setMe((m) => ({ ...m, cam: next })); emit('live:media', { mic: me.mic, cam: next });
  };
  const startShare = async () => {
    try {
      const ds = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: false });
      const track = ds.getVideoTracks()[0];
      emit('live:share', { start: true }, (r) => {
        if (!r?.ok) { track.stop(); return toast.info(REASONS[r?.reason] || 'Could not share your screen'); }
        screen.current = ds; replaceVideo(track); setMe((m) => ({ ...m, sharing: true })); track.onended = () => stopShare(true);
      });
    } catch (e) { if (e.name !== 'NotAllowedError') toast.error('Screen sharing is not available in this browser'); }
  };
  function stopShare(tell = true) {
    screen.current?.getTracks().forEach((t) => t.stop()); screen.current = null;
    replaceVideo(cam.current); setMe((m) => ({ ...m, sharing: false })); if (tell) emit('live:share', { start: false });
  }
  const toggleHand = () => { emit('live:hand', { raise: !me.hand }); setMe((m) => ({ ...m, hand: !m.hand })); };
  const react = (emoji) => { emit('live:react', { emoji }, (r) => !r?.ok && REASONS[r?.reason] && toast.info(REASONS[r.reason])); setPop(false); };
  const hostAct = (action, target, extra = {}) => emit('live:host', { action, target, ...extra }, (r) => r && !r.ok && toast.info(`Not allowed: ${r.reason}`));
  const changeSettings = (patch) => emit('live:host', { action: 'settings', settings: patch });
  const openPanel = (p) => { setPanel((cur) => (cur === p ? null : p)); if (p === 'chat') setUnread(0); };

  const finishRecording = async () => {
    if (!recRef.current) return null;
    setSaving({ text: 'Saving the recording…', pct: null });
    const out = await recRef.current.stop(); recRef.current = null;
    if (!out.bytes) return { saved: false };
    try { await api.post(`/courses/${courseId}/live/${liveId}/recording/finalize`, { durationSec: out.seconds }); return { saved: true, ok: out.ok }; } catch (e) { toast.error(e); return { saved: false }; }
  };
  const leave = async () => {
    if (isManager && recRef.current && !(await confirm({ title: 'Leave the class?', message: 'The class keeps running for others, but your recording stops now and what was recorded is saved to Lessons. To close the class for everyone, use End class instead.', confirmText: 'Leave & stop recording' }))) return;
    ending.current = true;
    const r = await finishRecording();
    if (r?.saved) toast.success('Recording saved to Lessons');
    onClosed({ reason: 'left' });
  };
  const endClass = async () => {
    if (!(await confirm({ title: 'End class for everyone?', message: recRef.current ? 'Everyone is disconnected and the recording is saved to Lessons. Please keep this tab open while it uploads.' : 'Everyone is disconnected.', confirmText: 'End class', danger: true }))) return;
    ending.current = true;
    await new Promise((res) => emit('live:end', {}, res));
    const r = await finishRecording();
    setSaving(null);
    if (r?.saved) toast.success('Recording saved. It is now in the Lessons tab.'); else if (recRef.current === null && opts.record) toast.info('No recording data was captured.');
    onClosed({ reason: 'ended-host' });
  };

  /* ---- layout ---- */
  const stageRef = useRef(); const [size, setSize] = useState({ w: 800, h: 500 });
  useEffect(() => { const el = stageRef.current; if (!el) return undefined; const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height })); ro.observe(el); return () => ro.disconnect(); }, []);
  const everyone = useMemo(() => [{ ...me, id: me.id || 'me', isLocal: true, stream: null }, ...Object.values(peers)], [me, peers]);
  const sharer = everyone.find((p) => p.sharing);
  const heard = Object.keys(speaking).find((id) => id !== 'me' && everyone.some((p) => p.id === id));
  const lastSpeaker = useRef(null); if (heard) lastSpeaker.current = heard;
  const mainId = pinned || sharer?.id || (view === 'speaker' ? (lastSpeaker.current || everyone.find((p) => p.isHost && !p.isLocal)?.id || everyone[everyone.length > 1 ? 1 : 0].id) : null);
  const spot = view === 'speaker' || pinned || sharer ? everyone.find((p) => p.id === mainId) || everyone[0] : null;
  const streamFor = (p) => (p.isLocal ? (me.sharing && screen.current ? screen.current : localStream.current) : p.stream);
  const T = (p, extra = {}) => <Tile key={p.id} p={p} stream={streamFor(p)} isLocal={!!p.isLocal} speaking={!!speaking[p.isLocal ? 'me' : p.id]} pinned={pinned === p.id} canModerate={isHostish} onPin={(id) => setPinned((v) => (v === id ? null : id))} onHost={hostAct} videoRef={setVideoEl} {...extra} />;
  const n = everyone.length; const cols = n <= 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 2 : n <= 9 ? 3 : 4; const rows = Math.ceil(n / cols);
  const tw = Math.max(120, Math.min((size.w - 12 * (cols - 1)) / cols, ((size.h - 12 * (rows - 1)) / rows) * (16 / 9)));

  const ctl = (label, Icon, on, onClick, extra = {}) => <button type="button" className={cx('ctl', extra.cls)} onClick={onClick} aria-label={label} aria-pressed={on}><Icon /><span>{label}</span>{extra.badge ? <i className="badge-dot">{extra.badge}</i> : null}</button>;
  const sidePanel = panel && (
    <aside className="live-side" aria-label="Class panel">
      <div className="live-tabs" role="tablist">
        {[['chat', 'Chat', LuMessageSquare], ['people', `People (${n})`, LuUsers], ...(isHostish ? [['controls', 'Controls', LuSettings2]] : [])].map(([id, label, Icon]) => <button key={id} role="tab" aria-selected={panel === id} onClick={() => { setPanel(id); if (id === 'chat') setUnread(0); }}><Icon /> {label}</button>)}
      </div>
      {panel === 'chat' && <ChatPanel messages={chat} me={me} enabled={settings.chat} canOverride={isHostish} onSend={(text) => emit('live:chat', { text }, (r) => !r?.ok && REASONS[r?.reason] && toast.info(REASONS[r.reason]))} />}
      {panel === 'people' && <PeoplePanel people={everyone} me={{ ...me, id: me.id || 'me' }} canModerate={isHostish} onHost={hostAct} pinned={pinned} onPin={(id) => setPinned((v) => (v === id ? null : id))} />}
      {panel === 'controls' && <ControlsPanel settings={settings} onChange={changeSettings} recording={{ on: rec.on, label: fmtClock(rec.secs) }} />}
    </aside>);

  return (
    <div className="live-shell" role="application" aria-label={`Live class: ${title}`}>
      <header className="live-top">
        <b>{title}</b><span className="rec-dot" style={{ background: 'rgba(239,68,68,.18)' }}>LIVE</span>
        {rec.on && <span className="rec-dot">REC {fmtClock(rec.secs)}</span>}
        <span className="grow" /><span className="small" style={{ opacity: .7 }}>{fmtClock(clock)} · <LuUsers style={{ verticalAlign: -2 }} /> {n}</span>
        <button className="tile-btn lg" aria-label="Gallery view" aria-pressed={view === 'gallery'} onClick={() => { setView('gallery'); setPinned(null); }} style={view === 'gallery' && !pinned ? { background: '#6366f1' } : undefined}><LuLayoutGrid /></button>
        <button className="tile-btn lg" aria-label="Speaker view" aria-pressed={view === 'speaker'} onClick={() => setView('speaker')} style={view === 'speaker' || pinned ? { background: '#6366f1' } : undefined}><LuPresentation /></button>
        <button className="tile-btn lg" aria-label="Full screen" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())}><LuMaximize /></button>
      </header>
      <div className="live-main">
        <div className="live-stage" ref={stageRef}>
          {spot ? (
            <div className="live-speaker">
              {T(spot, { big: true, fit: spot.sharing ? 'contain' : 'cover' })}
              <div className="live-strip">{everyone.filter((p) => p.id !== spot.id).map((p) => T(p))}</div>
            </div>
          ) : (
            <div className="live-grid-view" style={{ gridTemplateColumns: `repeat(${cols}, ${tw}px)` }}>{everyone.map((p) => <div key={p.id} style={{ width: tw }}>{T(p)}</div>)}</div>
          )}
          <ReactionLayer items={reactions} />
          {ccOn && caption && <div className="caption-bar"><b style={{ color: '#22d3ee' }}>{caption.name}: </b>{caption.text}</div>}
          {status !== 'live' && <div className="overlay-live"><div><span className="spinner" style={{ width: 30, height: 30 }} /><p className="mt">{status === 'reconnecting' ? 'Connection lost. Reconnecting…' : 'Joining the class…'}</p></div></div>}
          {saving && <div className="overlay-live"><div className="col gap" style={{ alignItems: 'center' }}><LuLoader className="spin" size={34} /><h3 style={{ color: '#fff' }}>{saving.text}</h3><p style={{ opacity: .7, maxWidth: 360 }}>Uploading the last part of the recording. Please keep this tab open for a moment.</p></div></div>}
          {prompt && <div className="overlay-live"><div className="card" style={{ background: '#14173a', color: '#fff', maxWidth: 380 }}><h3 style={{ color: '#fff' }}>{prompt.by} asks you to unmute</h3><p style={{ opacity: .7 }}>Your microphone is off. Turn it on to speak?</p><div className="row gap center"><Button variant="ghost" onClick={() => setPrompt(null)}>Not now</Button><Button onClick={() => { setPrompt(null); if (localStream.current?.getAudioTracks().length) { localStream.current.getAudioTracks().forEach((t) => { t.enabled = true; }); setMe((m) => ({ ...m, mic: true })); emit('live:media', { mic: true, cam: me.cam }); } }}>Unmute</Button></div></div></div>}
        </div>
        {sidePanel}
      </div>
      <footer className="live-bar">
        {ctl(me.mic ? 'Mute' : 'Unmute', me.mic ? LuMic : LuMicOff, me.mic, toggleMic, { cls: !me.mic && 'off' })}
        {ctl(me.cam ? 'Stop video' : 'Start video', me.cam ? LuVideo : LuVideoOff, me.cam, toggleCam, { cls: !me.cam && 'off' })}
        {ctl(me.sharing ? 'Stop share' : 'Share', me.sharing ? LuMonitorOff : LuMonitorUp, me.sharing, me.sharing ? () => stopShare(true) : startShare, { cls: me.sharing && 'on' })}
        {ctl(me.hand ? 'Lower hand' : 'Raise hand', LuHand, me.hand, toggleHand, { cls: me.hand && 'on' })}
        <div style={{ position: 'relative' }}>{ctl('React', LuSmile, pop, () => setPop((p) => !p))}{pop && <div className="popover">{REACTIONS.map((e) => <button key={e} onClick={() => react(e)} aria-label={`React ${e}`}>{e}</button>)}</div>}</div>
        {ctl('Captions', LuCaptions, ccOn, () => setCcOn((c) => !c), { cls: ccOn && 'on' })}
        {ctl('Chat', LuMessageSquare, panel === 'chat', () => openPanel('chat'), { badge: unread || null })}
        {ctl('People', LuUsers, panel === 'people', () => openPanel('people'), { badge: everyone.filter((p) => p.hand).length || null })}
        {isHostish && ctl('Controls', LuSettings2, panel === 'controls', () => openPanel('controls'))}
        {ctl('Leave', LuPhoneOff, false, leave, { cls: 'leave' })}
        {isManager && ctl('End class', LuSquare, false, endClass, { cls: 'end' })}
      </footer>
    </div>
  );
}

/* ----------------------------------------------------------------- Page */
export default function LiveRoom({ courseId, liveId }) {
  const { user } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const { data, error, reload } = useAsync(() => api.get(`/courses/${courseId}`), [courseId]);
  const [phase, setPhase] = useState('lobby');
  const [join, setJoin] = useState(null);
  const [end, setEnd] = useState(null);
  const streamRef = useRef(null);
  const joinedRef = useRef(false);
  // Release the camera only if the person leaves the lobby WITHOUT joining (the Room owns the tracks once joined).
  useEffect(() => () => { if (!joinedRef.current) streamRef.current?.getTracks().forEach((t) => t.stop()); }, []);

  const live = data?.course.liveSessions.find((l) => l._id === liveId);
  const isManager = !!data?.access.manages;
  const closed = (info) => { setEnd(info); setPhase('ended'); };
  let body;
  if (error) body = <div className="lobby"><ErrorState error={error} onRetry={reload} /></div>;
  else if (!data) body = <div className="lobby"><Skeleton h={300} w={600} r={24} /></div>;
  else if (phase === 'lobby') body = <Lobby live={live && { ...live, courseId }} courseName={data.course.name} isManager={isManager} user={user} streamRef={streamRef} onJoin={(o) => { joinedRef.current = true; setJoin(o); setPhase('room'); }} />;
  else if (phase === 'room') body = <Room courseId={courseId} liveId={liveId} user={user} isManager={isManager} title={live?.title || 'Live class'} localStream={streamRef} initial={{ mic: join.mic, cam: join.cam }} opts={{ record: join.record, captions: join.captions, hasCamera: !!streamRef.current?.getVideoTracks().length }} onClosed={closed} />;
  else {
    const msgs = { ended: ['Class ended', 'Thanks for joining! The recording will appear in the course Lessons shortly.'], 'ended-host': ['Class ended', 'Your recording has been saved to Lessons.'], kicked: ['Removed from class', 'The host removed you from this class.'], replaced: ['Joined elsewhere', 'You opened this class in another tab or device.'], left: ['You left the class', ''], full: ['Class is full', 'The host can raise the participant limit.'], error: ['Could not join', 'Please try again.'] };
    const [t, d] = msgs[end?.reason] || msgs.error;
    body = <div className="lobby"><div className="lobby-card" style={{ gridTemplateColumns: '1fr', textAlign: 'center', maxWidth: 520 }}><h2 style={{ color: '#fff' }}>{t}</h2><p style={{ opacity: .75 }}>{d}</p><div className="row gap center wrap"><Button onClick={() => nav(isManager ? `/instructor/courses/${courseId}` : `/learn/${courseId}`)}>{isManager ? 'Back to course' : 'Back to lessons'}</Button>{['left', 'replaced', 'error'].includes(end?.reason) && <Button variant="ghost" onClick={() => { joinedRef.current = false; streamRef.current = null; setPhase('lobby'); reload(); }}>Rejoin</Button>}</div></div></div>;
  }
  return createPortal(<div className="live-root" style={{ position: 'fixed', inset: 0, zIndex: 85, background: '#090a17' }}>{body}</div>, document.body);
}
