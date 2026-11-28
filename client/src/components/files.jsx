import { useEffect, useRef, useState } from 'react';
import { LuUpload, LuX, LuFileText, LuFileVideo, LuFileAudio, LuImage, LuFile, LuCircleCheck, LuDownload, LuExternalLink, LuTriangleAlert } from 'react-icons/lu';
import { api } from '../lib/api';
import { PURPOSES, assetUrl, fmtBytes, kindOfMime } from '../lib/assets';
import { useToast } from '../lib/contexts';
import { cx } from './ui';

const ICON = { video: LuFileVideo, 'live-recording': LuFileVideo, audio: LuFileAudio, image: LuImage, pdf: LuFileText, document: LuFileText, text: LuFileText, file: LuFile };
export { kindOfMime };

// Drag-and-drop uploader with live progress, preview and replace/remove. `value` = { url, name, size, kind } | null.
export function FileDrop({ purpose, value, onChange, label, hint, shape = 'rect', compact = false, disabled = false }) {
  const toast = useToast();
  const policy = PURPOSES[purpose];
  const input = useRef();
  const ctrl = useRef();
  const [over, setOver] = useState(false);
  const [pct, setPct] = useState(null); // null = idle, 0-100 = uploading
  const [localName, setLocalName] = useState('');

  const start = async (file) => {
    if (!file || disabled) return;
    if (file.size > policy.mb * 1024 * 1024) return toast.error(`That file is ${fmtBytes(file.size)}. The limit here is ${policy.mb} MB.`);
    setLocalName(file.name); setPct(0);
    ctrl.current = new AbortController();
    try { const r = await api.upload(file, purpose, { onProgress: setPct, signal: ctrl.current.signal }); onChange(r); }
    catch (e) { if (e.name !== 'AbortError') toast.error(e); }
    finally { setPct(null); if (input.current) input.current.value = ''; }
  };
  const drop = (e) => { e.preventDefault(); setOver(false); start(e.dataTransfer.files?.[0]); };

  if (pct !== null) {
    return (
      <div className={cx('drop uploading', compact && 'compact')} aria-live="polite">
        <div className="row between small"><b className="trunc">{localName}</b><button type="button" className="icon-btn" aria-label="Cancel upload" onClick={() => ctrl.current?.abort()}><LuX /></button></div>
        <div className="progress" style={{ margin: '10px 0 6px' }}><i style={{ width: `${pct}%` }} /></div>
        <span className="tiny muted">{pct < 100 ? `Uploading… ${pct}%` : 'Processing…'}</span>
      </div>
    );
  }

  if (value?.url) {
    const kind = value.kind || 'file';
    const Icon = ICON[kind] || LuFile;
    return (
      <div className={cx('drop filled', shape === 'circle' && 'circle')}>
        {kind === 'image' ? <img className={cx('drop-thumb', shape === 'circle' && 'round')} src={assetUrl(value.url)} alt="Uploaded preview" /> : <span className="drop-icon"><Icon /></span>}
        <div className="grow" style={{ minWidth: 0 }}>
          <b className="trunc small" style={{ display: 'block' }}><LuCircleCheck style={{ color: 'var(--ok)', verticalAlign: -2 }} /> {value.name || 'Uploaded file'}</b>
          <span className="tiny muted">{[value.size ? fmtBytes(value.size) : null, kind].filter(Boolean).join(' · ')}</span>
        </div>
        <div className="row gap-sm">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => input.current?.click()} disabled={disabled}>Replace</button>
          <button type="button" className="icon-btn" aria-label="Remove file" onClick={() => onChange(null)} disabled={disabled}><LuX /></button>
        </div>
        <input ref={input} type="file" hidden accept={policy.accept} onChange={(e) => start(e.target.files?.[0])} />
      </div>
    );
  }

  return (
    <div
      className={cx('drop', over && 'over', compact && 'compact', shape === 'circle' && 'circle')}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}
      onClick={() => input.current?.click()} role="button" tabIndex={0} aria-label={`Upload ${label || policy.label}`}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), input.current?.click())}
    >
      <span className="drop-orb"><LuUpload /></span>
      <b>{label || policy.label}</b>
      <span className="tiny muted">Drag & drop, or <u>browse</u> · up to {policy.mb} MB{hint ? ` · ${hint}` : ''}</span>
      <input ref={input} type="file" hidden accept={policy.accept} onChange={(e) => start(e.target.files?.[0])} />
    </div>
  );
}

// Shows any lesson/resource: video, audio, PDF, image or a download card. Legacy YouTube links are still embedded.
const ytId = (u = '') => /(?:youtu\.be\/|v=|embed\/)([\w-]{11})/.exec(u)?.[1];
export function MediaViewer({ url, kind, name, poster }) {
  const src = assetUrl(url);
  const yt = ytId(url);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [src]);

  if (!src) return <div className="audio-card"><LuFile size={40} style={{ color: 'var(--brand)' }} /><b>{name || 'No media file'}</b><span className="muted small">No file URL is attached to this lesson yet.</span></div>;
  if (yt) return <div className="video"><iframe title={name} src={`https://www.youtube.com/embed/${yt}`} allowFullScreen loading="lazy" /></div>;
  if (failed) {
    return (
      <div className="audio-card">
        <LuTriangleAlert size={40} style={{ color: 'var(--warn)' }} />
        <b>{name}</b>
        <span className="muted small">This media file could not be loaded. Re-upload the lesson or record a new session if the file was stored before cloud storage was enabled.</span>
        <a className="btn btn-ghost btn-sm" href={src} target="_blank" rel="noreferrer noopener"><LuExternalLink /> Open direct link</a>
      </div>
    );
  }
  if (kind === 'video' || kind === 'live-recording' || /\.(mp4|webm|mov|ogg)(?:[?#]|$)/i.test(url || '')) return <div className="video"><video key={src} src={src} poster={poster ? assetUrl(poster) : undefined} controls controlsList="nodownload" preload="metadata" playsInline onError={() => setFailed(true)} /></div>;
  if (kind === 'audio' || /\.(mp3|wav|m4a)(?:[?#]|$)/i.test(url || '')) return <div className="audio-card"><LuFileAudio size={40} style={{ color: 'var(--brand)' }} /><b>{name}</b><audio key={src} src={src} controls preload="metadata" style={{ width: '100%' }} onError={() => setFailed(true)} /></div>;
  if (kind === 'image' || /\.(png|jpe?g|webp|gif)(?:[?#]|$)/i.test(url || '')) return <div className="image-view"><img key={src} src={src} alt={name} onError={() => setFailed(true)} /></div>;
  if (kind === 'pdf' || /\.pdf(?:[?#]|$)/i.test(url || '')) return (
    <div className="pdf-view">
      <div className="row between small" style={{ padding: '8px 12px' }}><b className="trunc"><LuFileText style={{ verticalAlign: -2 }} /> {name}</b><a className="btn btn-ghost btn-sm" href={src} target="_blank" rel="noreferrer noopener"><LuExternalLink /> Open</a></div>
      <object data={`${src}#toolbar=1&navpanes=0`} type="application/pdf" aria-label={name}>
        <div className="audio-card" style={{ border: 0 }}><LuFileText size={40} style={{ color: 'var(--brand)' }} /><b>{name}</b><span className="muted small">This browser cannot show PDFs inline.</span><a className="btn btn-primary" href={src} target="_blank" rel="noreferrer noopener"><LuExternalLink /> Open PDF</a></div>
      </object>
    </div>);
  return <div className="audio-card"><LuFile size={40} style={{ color: 'var(--brand)' }} /><b>{name}</b><a className="btn btn-primary" href={src} download><LuDownload /> Download</a></div>;
}

// Compact list of downloadable files (assignment attachments etc.).
export function FileChips({ files = [] }) {
  if (!files.length) return null;
  return <div className="row gap-sm wrap">{files.map((f) => <a key={f.url} className="chip" href={assetUrl(f.url)} download target="_blank" rel="noreferrer noopener" style={{ textDecoration: 'none' }}><LuDownload style={{ verticalAlign: -2 }} /> {f.name || 'file'}{f.size ? ` · ${fmtBytes(f.size)}` : ''}</a>)}</div>;
}
