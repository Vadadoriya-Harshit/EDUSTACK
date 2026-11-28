import { useCallback, useEffect, useRef, useState } from 'react';
import { LuSend, LuSquare, LuImagePlus, LuMic, LuMicOff, LuCopy, LuVolume2, LuRefreshCw, LuX, LuBot, LuCheck } from 'react-icons/lu';
import { api } from '../lib/api';
import { assetUrl } from '../lib/assets';
import { useToast } from '../lib/contexts';
import { AiMark, Avatar, Markdown, cx } from './ui';
import { useAuth } from '../lib/contexts';

export const MODES = [
  ['general', 'General', '💬'], ['study', 'Study buddy', '📚'], ['coder', 'Coding mentor', '💻'], ['writer', 'Writing coach', '✍️'], ['interview', 'Mock interview', '🎤'], ['simple', 'Explain simply', '🧒'],
];
export const LANGS = ['', 'English', 'Hindi', 'Gujarati', 'Marathi', 'Tamil', 'Telugu', 'Bengali'];
const SPEECH = { '': navigator.language || 'en-US', English: 'en-IN', Hindi: 'hi-IN', Gujarati: 'gu-IN', Marathi: 'mr-IN', Tamil: 'ta-IN', Telugu: 'te-IN', Bengali: 'bn-IN' };

const SUGGEST = {
  student: ['Explain recursion in simple words', 'Plan my study week around 10 hours', 'Quiz me on what I learned today', 'Help me understand this problem (attach a photo)'],
  instructor: ['Write a clear assignment brief for a beginner project', 'Give me 5 discussion questions for my next live class', 'Draft a welcome message for new learners', 'Suggest ways to keep learners engaged'],
  admin: ['Summarise best practices for running an online academy', 'Write a policy for acceptable use of AI in courses', 'Draft an announcement about scheduled maintenance'],
};
const plain = (t) => t.replace(/```[\s\S]*?```/g, ' code block. ').replace(/[*_`#>]/g, '').replace(/\[S\d+\]/g, '');

// The conversation itself: used by the full Assistant page and the floating widget.
export function ChatView({ chatId, settings, onChatId, compact = false }) {
  const { user } = useAuth();
  const toast = useToast();
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [image, setImage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [upBusy, setUpBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(null);
  const [copied, setCopied] = useState(null);
  const ctrl = useRef(); const end = useRef(); const fileIn = useRef(); const justCreated = useRef(null); const rec = useRef(); const area = useRef();

  useEffect(() => {
    if (!chatId) { setMsgs([]); return undefined; }
    if (justCreated.current === chatId) return undefined; // we just created it locally: keep the live messages
    let dead = false;
    api.get(`/assistant/chats/${chatId}`).then((d) => !dead && setMsgs(d.chat.messages.map((m) => ({ id: m._id, role: m.role, text: m.text, imageUrl: m.imageUrl })))).catch((e) => toast.error(e));
    return () => { dead = true; };
  }, [chatId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs]);
  useEffect(() => () => { ctrl.current?.abort(); window.speechSynthesis?.cancel(); rec.current?.stop?.(); }, []);
  useEffect(() => { if (area.current) { area.current.style.height = 'auto'; area.current.style.height = `${Math.min(area.current.scrollHeight, 160)}px`; } }, [text]);

  const run = useCallback(async (payload, id) => {
    setBusy(true); ctrl.current = new AbortController();
    const patch = (fn) => setMsgs((m) => m.map((x, i) => (i === m.length - 1 ? fn(x) : x)));
    try {
      await api.stream(`/assistant/chats/${id}/messages`, payload, {
        signal: ctrl.current.signal,
        meta: (d) => patch((x) => ({ ...x, sources: d.sources })),
        delta: (d) => patch((x) => ({ ...x, text: x.text + d.text })),
        error: (d) => patch((x) => ({ ...x, text: x.text || `⚠️ ${d.message}`, failed: true })),
      });
    } catch (e) { if (e.name !== 'AbortError') patch((x) => ({ ...x, text: x.text || `⚠️ ${e.message}`, failed: true })); }
    patch((x) => ({ ...x, streaming: false })); setBusy(false);
  }, []);

  const send = async (override) => {
    const t = (override ?? text).trim();
    if ((!t && !image) || busy) return;
    let id = chatId;
    try {
      if (!id) { const c = await api.post('/assistant/chats', { mode: settings.mode, courseId: settings.courseId || undefined, language: settings.language }); id = c.chat._id; justCreated.current = id; onChatId?.(id); }
    } catch (e) { return toast.error(e); }
    setMsgs((m) => [...m, { id: `u${Date.now()}`, role: 'user', text: t, imageUrl: image?.url }, { id: `a${Date.now()}`, role: 'assistant', text: '', streaming: true }]);
    setText(''); const img = image; setImage(null);
    run({ text: t, imageUrl: img?.url }, id);
  };
  const regenerate = () => {
    if (busy || !chatId) return;
    setMsgs((m) => { const copy = [...m]; while (copy.length && copy[copy.length - 1].role === 'assistant') copy.pop(); return [...copy, { id: `a${Date.now()}`, role: 'assistant', text: '', streaming: true }]; });
    run({ regenerate: true }, chatId);
  };
  const attach = async (file) => {
    if (!file) return; setUpBusy(true);
    try { setImage(await api.upload(file, 'chat')); } catch (e) { toast.error(e); } finally { setUpBusy(false); if (fileIn.current) fileIn.current.value = ''; }
  };
  const listen = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return toast.info('Voice input works in Chrome, Edge and Safari.');
    if (listening) { rec.current?.stop(); return; }
    const r = new SR(); r.lang = SPEECH[settings.language] || SPEECH['']; r.interimResults = true; r.continuous = false;
    let base = text ? `${text} ` : '';
    r.onresult = (e) => { let s = ''; for (let i = 0; i < e.results.length; i += 1) s += e.results[i][0].transcript; setText(base + s); };
    r.onend = () => setListening(false); r.onerror = () => setListening(false);
    rec.current = r; setListening(true); try { r.start(); } catch { setListening(false); }
  };
  const speak = (m) => {
    const synth = window.speechSynthesis; if (!synth) return toast.info('Read-aloud is not supported in this browser.');
    if (speaking === m.id) { synth.cancel(); setSpeaking(null); return; }
    synth.cancel(); const u = new SpeechSynthesisUtterance(plain(m.text)); u.lang = SPEECH[settings.language] || SPEECH['']; u.onend = () => setSpeaking(null); setSpeaking(m.id); synth.speak(u);
  };
  const copy = (m) => navigator.clipboard?.writeText(m.text).then(() => { setCopied(m.id); setTimeout(() => setCopied(null), 1500); });
  const lastAi = [...msgs].reverse().find((m) => m.role === 'assistant');

  return (
    <>
      <div className="chat-scroll">
        {msgs.length === 0 && (
          <div className="col" style={{ margin: 'auto', alignItems: 'center', gap: 16, textAlign: 'center', width: '100%' }}>
            <div className="state" style={{ padding: 0 }}><div className="orb"><AiMark /></div><h2 style={{ marginBottom: 4 }}>Hi {user.firstName}, how can I help?</h2><p className="muted" style={{ margin: 0 }}>Ask anything: study help, code, writing, careers, or how to use EduStack. You can attach a photo of a problem or talk to me.</p></div>
            {!compact && <div className="sugg">{(SUGGEST[user.role] || SUGGEST.student).map((s) => <button key={s} onClick={() => send(s)}>{s}</button>)}</div>}
          </div>)}
        {msgs.map((m) => (
          <div key={m.id} className={cx('cmsg', m.role === 'user' ? 'me' : 'ai')}>
            {m.role === 'assistant' ? <div className="avatar" style={{ width: 32, height: 32 }}><LuBot /></div> : <Avatar name={user.fullName} src={user.avatarUrl} />}
            <div className="cmsg-body">
              <div className="cbub">
                {m.imageUrl && <img className="attach" src={assetUrl(m.imageUrl)} alt="Attached" />}
                {m.role === 'user' ? <span style={{ whiteSpace: 'pre-wrap' }}>{m.text}</span> : (m.text ? <Markdown text={m.text} /> : <span className="spinner" />)}
                {m.streaming && m.text && <span className="caret" />}
                {m.sources?.length > 0 && !m.streaming && <div className="row gap-sm wrap mt">{m.sources.map((s) => <span key={s.id} className="badge badge-brand">{s.id} · {s.label}</span>)}</div>}
              </div>
              {m.role === 'assistant' && !m.streaming && m.text && !m.failed && (
                <div className="cactions">
                  <button onClick={() => copy(m)}>{copied === m.id ? <LuCheck /> : <LuCopy />} {copied === m.id ? 'Copied' : 'Copy'}</button>
                  <button onClick={() => speak(m)}><LuVolume2 /> {speaking === m.id ? 'Stop' : 'Read aloud'}</button>
                  {m.id === lastAi?.id && <button onClick={regenerate}><LuRefreshCw /> Regenerate</button>}
                </div>)}
            </div>
          </div>))}
        <div ref={end} />
      </div>
      <div className="composer">
        <div className="composer-box">
          {image && <div className="row gap-sm" style={{ padding: '2px 4px' }}><img src={assetUrl(image.url)} alt="" style={{ height: 52, borderRadius: 10 }} /><button className="icon-btn" aria-label="Remove photo" onClick={() => setImage(null)}><LuX /></button></div>}
          <textarea ref={area} rows={1} value={text} placeholder={listening ? 'Listening…' : 'Message EduStack Assistant…  (Enter to send, Shift+Enter for a new line)'} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} maxLength={4000} aria-label="Message the assistant" />
          <div className="composer-tools">
            <button type="button" className="icon-btn" aria-label="Attach a photo" title="Attach a photo of a problem" onClick={() => fileIn.current?.click()} disabled={upBusy || busy}>{upBusy ? <span className="spinner" /> : <LuImagePlus />}</button>
            <input ref={fileIn} type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => attach(e.target.files?.[0])} />
            <button type="button" className="icon-btn" aria-label={listening ? 'Stop listening' : 'Speak your question'} onClick={listen} style={listening ? { color: 'var(--bad)' } : undefined}>{listening ? <LuMicOff /> : <LuMic />}</button>
            <span className="grow" />
            {busy ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => ctrl.current?.abort()}><LuSquare /> Stop</button> : <button type="button" className="btn btn-primary btn-sm" onClick={() => send()} disabled={!text.trim() && !image} aria-label="Send"><LuSend /> Send</button>}
          </div>
        </div>
        {!compact && <p className="tiny faint" style={{ textAlign: 'center', margin: '8px 0 0' }}>AI can make mistakes. Check important facts, and do your own graded work.</p>}
      </div>
    </>
  );
}
