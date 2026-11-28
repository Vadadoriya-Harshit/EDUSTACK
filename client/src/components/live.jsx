import { memo, useEffect, useRef, useState } from 'react';
import { LuMic, LuMicOff, LuHand, LuPin, LuPinOff, LuMonitorUp, LuEllipsis, LuCrown, LuShield, LuSend, LuSmile, LuVideoOff, LuUserX, LuBellRing, LuVolumeX, LuLock } from 'react-icons/lu';
import { assetUrl } from '../lib/assets';
import { initials, timeAgo } from '../lib/hooks';
import { cx } from './ui';

export const EMOJIS = ['😀', '😂', '🥳', '😍', '🤔', '😮', '😢', '😎', '👍', '👏', '🙌', '🙏', '💪', '🔥', '🎉', '❤️', '✅', '❓', '💡', '📌', '🚀', '⭐', '👀', '🤝'];
export const REACTIONS = ['👍', '👏', '❤️', '😂', '🎉', '😮', '🙌', '🔥'];

// Profile photo or initial letter, used whenever a camera is off.
export function BigAvatar({ name, src }) {
  return (
    <div className="tile-avatar">
      {src ? <img src={assetUrl(src)} alt={name} /> : <span>{initials(name)}</span>}
    </div>
  );
}

export const Tile = memo(function Tile({ p, stream, isLocal, speaking, fit, pinned, canModerate, onPin, onHost, videoRef, big }) {
  const ref = useRef();
  const [menu, setMenu] = useState(false);
  useEffect(() => { if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream || null; }, [stream]);
  useEffect(() => { videoRef?.(p.id, ref.current); return () => videoRef?.(p.id, null); }, [p.id, videoRef]);
  const showVideo = stream && (p.cam || p.sharing);
  return (
    <div className={cx('tile', speaking && 'speaking', big && 'big', p.sharing && 'sharing')} onMouseLeave={() => setMenu(false)}>
      <video ref={ref} autoPlay playsInline muted={isLocal} style={{ objectFit: p.sharing || fit === 'contain' ? 'contain' : 'cover', transform: isLocal && !p.sharing ? 'scaleX(-1)' : undefined, opacity: showVideo ? 1 : 0 }} />
      {!showVideo && <BigAvatar name={p.name} src={p.avatarUrl} />}
      <div className="tile-top">
        {p.hand && <span className="pill-mini hand"><LuHand /></span>}
        {p.sharing && <span className="pill-mini"><LuMonitorUp /> presenting</span>}
        <span className="grow" />
        <button type="button" className="tile-btn" onClick={() => onPin(p.id)} aria-label={pinned ? 'Unpin' : 'Pin to spotlight'}>{pinned ? <LuPinOff /> : <LuPin />}</button>
        {canModerate && !isLocal && !p.isHost && (
          <div style={{ position: 'relative' }}>
            <button type="button" className="tile-btn" onClick={() => setMenu((m) => !m)} aria-label={`Moderate ${p.name}`}><LuEllipsis /></button>
            {menu && <div className="tile-menu">
              <button onClick={() => { onHost('mute', p.id); setMenu(false); }}><LuMicOff /> Mute</button>
              <button onClick={() => { onHost('ask-unmute', p.id); setMenu(false); }}><LuBellRing /> Ask to unmute</button>
              <button onClick={() => { onHost('cam-off', p.id); setMenu(false); }}><LuVideoOff /> Turn camera off</button>
              <button className="danger" onClick={() => { onHost('kick', p.id); setMenu(false); }}><LuUserX /> Remove from class</button>
            </div>}
          </div>)}
      </div>
      <div className="tile-name">
        {p.mic ? <LuMic /> : <LuMicOff className="off" />}
        <span className="trunc">{p.name}{isLocal ? ' (you)' : ''}</span>
        {p.isHost && <LuCrown title="Host" style={{ color: '#fbbf24' }} />}
        {p.isCohost && <LuShield title="Co-host" style={{ color: '#22d3ee' }} />}
      </div>
    </div>
  );
});

export function EmojiGrid({ onPick }) {
  return <div className="emoji-grid">{EMOJIS.map((e) => <button key={e} type="button" onClick={() => onPick(e)} aria-label={`Insert ${e}`}>{e}</button>)}</div>;
}

export function ChatPanel({ messages, me, enabled, canOverride, onSend }) {
  const [text, setText] = useState('');
  const [emoji, setEmoji] = useState(false);
  const end = useRef();
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [messages.length]);
  const can = enabled || canOverride;
  const send = (e) => { e.preventDefault(); if (!text.trim() || !can) return; onSend(text); setText(''); setEmoji(false); };
  return (
    <div className="panel-body">
      <div className="panel-scroll">
        {messages.length === 0 && <p className="muted small" style={{ textAlign: 'center', marginTop: 40 }}>No messages yet.<br />Say hello 👋</p>}
        {messages.map((m) => {
          const mine = m.from.id === me.id;
          return (
            <div key={m.id} className={cx('msg', mine && 'mine')}>
              {!mine && <div className="avatar" style={{ width: 28, height: 28, fontSize: '.65rem' }}>{m.from.avatarUrl ? <img src={assetUrl(m.from.avatarUrl)} alt="" style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }} /> : initials(m.from.name)}</div>}
              <div className="msg-bubble"><div className="tiny" style={{ opacity: .7 }}>{mine ? 'You' : m.from.name}{m.from.role === 'instructor' ? ' · Host' : ''} · {timeAgo(m.at)}</div><div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{m.text}</div></div>
            </div>);
        })}
        <div ref={end} />
      </div>
      {!enabled && <div className="tiny" style={{ padding: '6px 12px', color: '#fbbf24' }}><LuLock style={{ verticalAlign: -2 }} /> Chat is turned off for participants{canOverride ? ' (you can still write)' : ''}.</div>}
      {emoji && <EmojiGrid onPick={(e) => setText((t) => t + e)} />}
      <form className="chat-compose" onSubmit={send}>
        <button type="button" className="tile-btn lg" aria-label="Emoji" onClick={() => setEmoji((v) => !v)}><LuSmile /></button>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={can ? 'Message everyone…' : 'Chat is off'} maxLength={500} disabled={!can} aria-label="Chat message" />
        <button type="submit" className="tile-btn lg send" disabled={!text.trim() || !can} aria-label="Send"><LuSend /></button>
      </form>
    </div>
  );
}

export function PeoplePanel({ people, me, canModerate, onHost, pinned, onPin }) {
  const [open, setOpen] = useState(null);
  const sorted = [...people].sort((a, b) => (b.hand - a.hand) || (b.isHost - a.isHost) || a.name.localeCompare(b.name));
  return (
    <div className="panel-body">
      {canModerate && (
        <div className="row gap-sm wrap" style={{ padding: 12, borderBottom: '1px solid rgba(255,255,255,.08)' }}>
          <button className="mini-btn" onClick={() => onHost('mute-all', null, { lock: false })}><LuVolumeX /> Mute all</button>
          <button className="mini-btn" onClick={() => onHost('mute-all', null, { lock: true })}><LuLock /> Mute all & lock</button>
          <button className="mini-btn" onClick={() => onHost('lower-all')}><LuHand /> Lower hands</button>
        </div>)}
      <div className="panel-scroll">
        {sorted.map((p) => (
          <div key={p.id} className="person">
            <div className="avatar" style={{ width: 34, height: 34 }}>{p.avatarUrl ? <img src={assetUrl(p.avatarUrl)} alt="" style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }} /> : initials(p.name)}</div>
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="trunc small"><b>{p.name}</b>{p.id === me.id && ' (you)'} {p.isHost && <LuCrown style={{ color: '#fbbf24', verticalAlign: -2 }} />}{p.isCohost && <LuShield style={{ color: '#22d3ee', verticalAlign: -2 }} />}</div>
              <div className="tiny" style={{ opacity: .6 }}>{p.isHost ? 'Host' : p.isCohost ? 'Co-host' : p.role}</div>
            </div>
            {p.hand && <span className="pill-mini hand"><LuHand /></span>}
            {p.mic ? <LuMic style={{ opacity: .8 }} /> : <LuMicOff className="off" />}
            {p.cam ? null : <LuVideoOff style={{ opacity: .5 }} />}
            <button className="tile-btn" onClick={() => onPin(p.id)} aria-label="Pin">{pinned === p.id ? <LuPinOff /> : <LuPin />}</button>
            {canModerate && p.id !== me.id && !p.isHost && (
              <div style={{ position: 'relative' }}>
                <button className="tile-btn" onClick={() => setOpen(open === p.id ? null : p.id)} aria-label={`Actions for ${p.name}`}><LuEllipsis /></button>
                {open === p.id && <div className="tile-menu" style={{ right: 0 }}>
                  <button onClick={() => { onHost('mute', p.id); setOpen(null); }}><LuMicOff /> Mute</button>
                  <button onClick={() => { onHost('ask-unmute', p.id); setOpen(null); }}><LuBellRing /> Ask to unmute</button>
                  <button onClick={() => { onHost('cam-off', p.id); setOpen(null); }}><LuVideoOff /> Turn camera off</button>
                  {p.hand && <button onClick={() => { onHost('lower-hand', p.id); setOpen(null); }}><LuHand /> Lower hand</button>}
                  {me.isHost && <button onClick={() => { onHost('promote', p.id); setOpen(null); }}><LuShield /> {p.isCohost ? 'Remove co-host' : 'Make co-host'}</button>}
                  <button className="danger" onClick={() => { onHost('kick', p.id); setOpen(null); }}><LuUserX /> Remove from class</button>
                </div>}
              </div>)}
          </div>))}
      </div>
    </div>
  );
}

const Switch = ({ on, onChange, label, hint }) => (
  <label className="switch-row"><span><b className="small">{label}</b>{hint && <div className="tiny" style={{ opacity: .6 }}>{hint}</div>}</span>
    <button type="button" role="switch" aria-checked={on} className={cx('switch', on && 'on')} onClick={() => onChange(!on)}><i /></button></label>
);

export function ControlsPanel({ settings, onChange, recording }) {
  return (
    <div className="panel-body"><div className="panel-scroll" style={{ padding: 14 }}>
      <Switch on={settings.chat} onChange={(v) => onChange({ chat: v })} label="Participants can chat" />
      <Switch on={!settings.micLocked} onChange={(v) => onChange({ micLocked: !v })} label="Participants can unmute themselves" hint="Turn off to keep everyone muted until you ask" />
      <Switch on={settings.share === 'all'} onChange={(v) => onChange({ share: v ? 'all' : 'host' })} label="Participants can share their screen" hint="Only one person can present at a time" />
      <Switch on={settings.reactions} onChange={(v) => onChange({ reactions: v })} label="Emoji reactions" />
      <div className="card" style={{ background: 'rgba(255,255,255,.06)', border: 0, marginTop: 14 }}>
        <b className="small">Recording</b>
        <div className="tiny" style={{ opacity: .7, marginTop: 4 }}>{recording.on ? `Recording in progress · ${recording.label}. It is saved to Lessons when you end the class.` : 'Recording is off for this class.'}</div>
      </div>
    </div></div>
  );
}

// Floating emoji that drift up the stage.
export function ReactionLayer({ items }) {
  return <div className="reaction-layer" aria-hidden="true">{items.map((r) => <div key={r.id} className="reaction" style={{ left: `${r.x}%` }}><span>{r.emoji}</span><small>{r.name}</small></div>)}</div>;
}
