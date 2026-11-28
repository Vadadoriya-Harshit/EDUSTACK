import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LuStar, LuSearch, LuInbox, LuTriangleAlert, LuChevronLeft, LuChevronRight, LuX, LuArrowUp, LuArrowDown, LuCalendar } from 'react-icons/lu';
import { initials } from '../lib/hooks';
import { assetUrl } from '../lib/assets';
import { sound } from '../lib/sound';

export const cx = (...a) => a.filter(Boolean).join(' ');

export function BrandMark({ size = 21 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <path d="M14 19.5 5 15.2l2.6-1.2L14 17.1l6.4-3.1 2.6 1.2L14 19.5Z" fill="currentColor" fillOpacity=".45" />
      <path d="M14 15.6 5 11.3l2.6-1.2L14 13.2l6.4-3.1 2.6 1.2-9 4.3Z" fill="currentColor" fillOpacity=".76" />
      <path d="M14 4.5 23 8.8 14 13.1 5 8.8 14 4.5Z" fill="currentColor" />
      <path d="M9.5 21.4 14 23.5l4.5-2.1v2.1L14 25.6l-4.5-2.1v-2.1Z" fill="currentColor" fillOpacity=".9" />
    </svg>
  );
}

/** Shared Liquid Glass splash & route-suspense loader across EduStack. */
export function AppLoader({ full = false, label = 'Loading EduStack', sub = 'Preparing workspace…' }) {
  return (
    <div className={cx('app-loader', full && 'full')} role="status" aria-live="polite" aria-label={label}>
      <div className="app-loader-card glass">
        <div className="loader-orbit" aria-hidden="true">
          <span className="loader-ring" />
          <span className="loader-ring loader-ring-2" />
          <span className="loader-emblem"><BrandMark size={28} /></span>
        </div>
        <div className="loader-title">Edu<span className="brand-accent">Stack</span></div>
        <div className="loader-label">{label}</div>
        {sub && <div className="tiny muted">{sub}</div>}
        <div className="loader-track" aria-hidden="true"><i /></div>
      </div>
    </div>
  );
}

// Proprietary EduStack AI emblem (hexagonal stacked core, distinct from third-party star/sparkle logos).
export function AiMark({ size = '1em', className, style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} style={style} aria-hidden="true">
      <path d="M12 2.5 19.5 6.8v8.4L12 19.5l-7.5-4.3V6.8L12 2.5Z" />
      <path d="M8.5 11.2 12 13.2l3.5-2" />
      <path d="M8.5 14.5 12 16.5l3.5-2" />
      <circle cx="12" cy="8.2" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function Button({ variant = 'primary', size, block, loading, icon: Icon, children, className, onClick, ...p }) {
  return (
    <button
      className={cx('btn', `btn-${variant}`, size && `btn-${size}`, block && 'btn-block', className)}
      disabled={loading || p.disabled}
      onClick={(e) => { sound.tap(); onClick?.(e); }}
      {...p}
    >
      {loading ? <span className="spinner" /> : Icon ? <Icon /> : null}
      {children}
    </button>
  );
}
export const Card = ({ className, hover, flush, children, ...p }) => <div className={cx('card', hover && 'card-hover', flush && 'card-flush', className)} {...p}>{children}</div>;
export const Badge = ({ tone, children, className }) => <span className={cx('badge', tone && `badge-${tone}`, className)}>{children}</span>;
export const Avatar = ({ name, src, size }) => (src ? <img className={cx('avatar', size === 'lg' && 'avatar-lg')} src={assetUrl(src)} alt={name} /> : <span className={cx('avatar', size === 'lg' && 'avatar-lg')} aria-label={name}>{initials(name)}</span>);
export const Progress = ({ value = 0, label }) => <div className="progress" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label || 'Progress'}><i style={{ width: `${Math.min(100, Math.max(0, value))}%` }} /></div>;
export const Skeleton = ({ h = 16, w = '100%', r }) => <div className="skeleton" style={{ height: h, width: w, borderRadius: r }} aria-hidden="true" />;

export function SkeletonCards({ n = 6 }) {
  return <div className="auto-grid">{Array.from({ length: n }, (_, i) => <div key={i} className="card card-flush"><Skeleton h={140} r={0} /><div className="col gap" style={{ padding: 18 }}><Skeleton h={18} w="70%" /><Skeleton w="100%" /><Skeleton w="45%" /></div></div>)}</div>;
}
export function SkeletonRows({ n = 5 }) {
  return <div className="col gap">{Array.from({ length: n }, (_, i) => <Skeleton key={i} h={46} r={12} />)}</div>;
}

export function EmptyState({ icon: Icon = LuInbox, title, text, action }) {
  return <div className="state"><div className="orb"><Icon /></div><h3>{title}</h3>{text && <p className="muted" style={{ maxWidth: 420, margin: '0 auto 16px' }}>{text}</p>}{action}</div>;
}
export function ErrorState({ error, onRetry }) {
  return <div className="state error"><div className="orb"><LuTriangleAlert /></div><h3>Something went wrong</h3><p className="muted">{error?.message || 'Please try again.'}</p>{onRetry && <Button variant="ghost" onClick={() => onRetry()}>Try again</Button>}</div>;
}

export function PageHeader({ title, subtitle, actions }) {
  return <div className="page-head"><div><h1>{title}</h1>{subtitle && <p className="muted">{subtitle}</p>}</div>{actions && <div className="row gap wrap">{actions}</div>}</div>;
}

export function Stat({ icon: Icon, value, label, trend }) {
  return <Card className="stat"><div className="icon"><Icon /></div><div className="value">{value}</div><div className="label">{label}{trend}</div></Card>;
}

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  // Rendered in a portal so `position: fixed` is never trapped by an animated/transformed ancestor.
  return createPortal(
    <div className="overlay" onMouseDown={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} style={wide ? { width: 'min(860px,100%)' } : undefined} onMouseDown={(e) => e.stopPropagation()}>
        <div className="row between mb"><h3 style={{ margin: 0 }}>{title}</h3><button className="icon-btn" aria-label="Close" onClick={onClose}><LuX /></button></div>
        {children}
      </div>
    </div>,
    document.body
  );
}

export function Field({ label, error, children, htmlFor }) {
  return <div className="field">{label && <label htmlFor={htmlFor}>{label}</label>}{children}{error && <span className="field-error" role="alert">{error}</span>}</div>;
}
export const Input = ({ id, error, ...p }) => <input id={id} className="input" aria-invalid={!!error} {...p} />;
export const Textarea = (p) => <textarea className="textarea" {...p} />;
export const Select = ({ children, ...p }) => <select className="select" {...p}>{children}</select>;

const isoToDmy = (iso = '') => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
};

const dmyToIso = (dmy = '') => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(dmy).trim());
  if (!m) return null;
  const d = Number(m[1]), mo = Number(m[2]), y = Number(m[3]);
  if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
};

const formatDmyTyping = (raw, prev) => {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length < prev.replace(/\D/g, '').length) return raw.replace(/[^\d/]/g, '').slice(0, 10);
  if (digits.length > 4) return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
  if (digits.length > 2) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return digits;
};

// Always displays and accepts dd/mm/yyyy while preserving YYYY-MM-DD value semantics and a native calendar picker.
export function DateInput({ id, value = '', onChange, min, max, required, error, placeholder = 'dd/mm/yyyy', bare = false }) {
  const [text, setText] = useState(() => isoToDmy(value));
  const textRef = useRef(null);
  const pickerRef = useRef(null);

  useEffect(() => {
    const parsed = dmyToIso(text);
    if ((value || '') !== (parsed || '') && (value || !parsed)) setText(isoToDmy(value));
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const validateText = (nextText, iso) => {
    if (!textRef.current) return;
    if (!nextText.trim()) textRef.current.setCustomValidity('');
    else if (!iso) textRef.current.setCustomValidity('Enter a valid date as dd/mm/yyyy');
    else if (min && iso < min) textRef.current.setCustomValidity(`Date must be on or after ${isoToDmy(min)}`);
    else if (max && iso > max) textRef.current.setCustomValidity(`Date must be on or before ${isoToDmy(max)}`);
    else textRef.current.setCustomValidity('');
  };

  const emit = (iso) => onChange?.({ target: { value: iso } });

  const inner = (
    <>
      <input
        ref={textRef}
        id={id}
        type="text"
        className="dt-date"
        inputMode="numeric"
        maxLength={10}
        placeholder={placeholder}
        aria-label="Date (dd/mm/yyyy)"
        value={text}
        required={required}
        aria-invalid={!!error}
        onChange={(e) => {
          const next = formatDmyTyping(e.target.value, text);
          setText(next);
          const iso = dmyToIso(next);
          validateText(next, iso);
          if (!next.trim()) emit('');
          else if (iso && (!min || iso >= min) && (!max || iso <= max)) emit(iso);
        }}
      />
      <span className="dt-pick" title="Choose date">
        <LuCalendar size={16} />
        <input
          ref={pickerRef}
          type="date"
          tabIndex={-1}
          aria-label="Open calendar"
          value={value || ''}
          min={min}
          max={max}
          onChange={(e) => {
            const iso = e.target.value;
            const dmy = isoToDmy(iso);
            setText(dmy);
            validateText(dmy, iso);
            emit(iso);
          }}
          onClick={() => pickerRef.current?.showPicker?.()}
        />
      </span>
    </>
  );

  return bare ? inner : <div className="dt-wrap">{inner}</div>;
}

// Always displays and accepts dd/mm/yyyy + time while emitting YYYY-MM-DDTHH:mm like datetime-local.
export function DateTimeInput({ id, value = '', onChange, min, max, required, error, defaultTime = '09:00' }) {
  const [datePart, timePart] = String(value || '').split('T');
  const [dateVal, setDateVal] = useState(datePart || '');
  const [timeVal, setTimeVal] = useState((timePart || '').slice(0, 5));
  const last = useRef(value || '');

  useEffect(() => {
    const v = value || '';
    if (v === last.current) return;
    last.current = v;
    const [d, t] = v.split('T');
    setDateVal(d || '');
    setTimeVal((t || '').slice(0, 5));
  }, [value]);

  const emit = (d, t) => {
    const next = d && t ? `${d}T${t}` : '';
    if (next !== last.current) {
      last.current = next;
      onChange?.({ target: { value: next } });
    }
  };

  const minDate = min ? String(min).split('T')[0] : undefined;
  const maxDate = max ? String(max).split('T')[0] : undefined;

  return (
    <div className="dt-wrap" style={{ paddingRight: 10 }}>
      <DateInput
        bare
        id={id}
        value={dateVal}
        min={minDate}
        max={maxDate}
        required={required || !!timeVal}
        error={error}
        onChange={(e) => {
          const d = e.target.value;
          const nextT = d ? (timeVal || defaultTime) : '';
          setDateVal(d);
          setTimeVal(nextT);
          emit(d, nextT);
        }}
      />
      <span className="dt-sep" aria-hidden="true" />
      <input
        type="time"
        className="dt-time"
        aria-label="Time"
        value={timeVal}
        required={required || !!dateVal}
        onChange={(e) => {
          const t = e.target.value;
          setTimeVal(t);
          emit(dateVal, t);
        }}
      />
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder = 'Search…' }) {
  return <div className="search"><LuSearch /><input className="input" type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} /></div>;
}

export function Tabs({ tabs, value, onChange }) {
  return <div className="tabs" role="tablist">{tabs.map((t) => <button key={t.id} role="tab" className="tab" aria-selected={value === t.id} onClick={() => { sound.tap(); onChange(t.id); }}>{t.icon && <t.icon />}{t.label}{t.count != null && <Badge>{t.count}</Badge>}</button>)}</div>;
}

export function Chips({ options, value, onChange }) {
  return <div className="chips">{options.map((o) => <button key={o.value} className="chip" aria-pressed={value === o.value} onClick={() => { sound.tap(); onChange(o.value); }}>{o.label}</button>)}</div>;
}

export function Pagination({ meta, onPage }) {
  if (!meta || meta.pages <= 1) return meta ? <div className="pager muted small">{meta.total} result{meta.total === 1 ? '' : 's'}</div> : null;
  const from = (meta.page - 1) * meta.limit + 1;
  return (
    <div className="pager">
      <span className="muted small">{from}–{Math.min(meta.page * meta.limit, meta.total)} of {meta.total}</span>
      <div className="row gap-sm">
        <Button variant="ghost" size="sm" icon={LuChevronLeft} disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)} aria-label="Previous page" />
        <span className="small">Page {meta.page} / {meta.pages}</span>
        <Button variant="ghost" size="sm" icon={LuChevronRight} disabled={meta.page >= meta.pages} onClick={() => onPage(meta.page + 1)} aria-label="Next page" />
      </div>
    </div>
  );
}

// columns: [{ key, header, render?, sortable? }] — sort is "field:asc|desc" handled by the parent (server side).
export function DataTable({ columns, rows, sort, onSort, empty, rowKey = '_id' }) {
  const [field, dir] = (sort || '').split(':');
  return (
    <div className="table-wrap">
      <table className="table">
        <thead><tr>{columns.map((c) => (
          <th key={c.key} className={c.sortable ? 'sortable' : undefined} onClick={c.sortable ? () => onSort(`${c.key}:${field === c.key && dir === 'desc' ? 'asc' : 'desc'}`) : undefined} aria-sort={field === c.key ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}>
            {c.header}{field === c.key && (dir === 'asc' ? <LuArrowUp style={{ marginLeft: 4, verticalAlign: -2 }} /> : <LuArrowDown style={{ marginLeft: 4, verticalAlign: -2 }} />)}
          </th>))}</tr></thead>
        <tbody>{rows.length ? rows.map((r) => <tr key={r[rowKey]}>{columns.map((c) => <td key={c.key}>{c.render ? c.render(r) : r[c.key]}</td>)}</tr>) : <tr><td colSpan={columns.length}>{empty}</td></tr>}</tbody>
      </table>
    </div>
  );
}

// Small, safe Markdown renderer for AI output: headings, bold/italic/code, links, quotes, lists, fenced code with a copy button.
// No raw HTML is ever injected; links are limited to http(s).
function CodeBlock({ lang, code }) {
  const [done, setDone] = useState(false);
  return (
    <div className="codeblock">
      <div className="codebar"><span>{lang || 'code'}</span><button type="button" onClick={() => { navigator.clipboard?.writeText(code).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }); }}>{done ? 'Copied ✓' : 'Copy'}</button></div>
      <pre><code>{code}</code></pre>
    </div>
  );
}
export function Markdown({ text }) {
  const inline = (s, k) => s.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\[S\d+\])/g).map((p, i) => {
    if (/^\*\*/.test(p)) return <strong key={`${k}${i}`}>{p.slice(2, -2)}</strong>;
    if (/^`/.test(p)) return <code key={`${k}${i}`}>{p.slice(1, -1)}</code>;
    if (/^\*[^*]/.test(p)) return <em key={`${k}${i}`}>{p.slice(1, -1)}</em>;
    const link = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(p);
    if (link) return <a key={`${k}${i}`} href={link[2]} target="_blank" rel="noreferrer noopener">{link[1]}</a>;
    if (/^\[S\d+\]$/.test(p)) return <span key={`${k}${i}`} className="cite">{p.slice(1, -1)}</span>;
    return p;
  });
  const blocks = []; let list = null; let fence = null;
  String(text).split('\n').forEach((line) => {
    const fm = /^\s*```(\w*)/.exec(line);
    if (fence) { if (fm) { blocks.push({ code: fence.lines.join('\n'), lang: fence.lang }); fence = null; } else fence.lines.push(line); return; }
    if (fm) { if (list) { blocks.push(list); list = null; } fence = { lang: fm[1], lines: [] }; return; }
    const li = /^\s*(?:[-*]|\d+\.)\s+(.*)/.exec(line);
    if (li) { (list ||= { items: [], ordered: /^\s*\d/.test(line) }).items.push(li[1]); return; }
    if (list) { blocks.push(list); list = null; }
    if (/^#{1,4}\s/.test(line)) blocks.push({ h: line.replace(/^#+\s/, '') });
    else if (/^>\s?/.test(line)) blocks.push({ q: line.replace(/^>\s?/, '') });
    else if (line.trim()) blocks.push({ p: line });
  });
  if (fence) blocks.push({ code: fence.lines.join('\n'), lang: fence.lang }); // unterminated fence while streaming
  if (list) blocks.push(list);
  return <div className="md">{blocks.map((b, i) => b.code !== undefined ? <CodeBlock key={i} lang={b.lang} code={b.code} /> : b.h ? <h4 key={i}>{inline(b.h, i)}</h4> : b.q ? <blockquote key={i}>{inline(b.q, i)}</blockquote> : b.p ? <p key={i}>{inline(b.p, i)}</p> : b.ordered ? <ol key={i}>{b.items.map((t, j) => <li key={j}>{inline(t, `${i}-${j}`)}</li>)}</ol> : <ul key={i}>{b.items.map((t, j) => <li key={j}>{inline(t, `${i}-${j}`)}</li>)}</ul>)}</div>;
}

export function useDisclosure(initial = false) {
  const [open, setOpen] = useState(initial);
  return { open, show: () => setOpen(true), hide: () => setOpen(false), toggle: () => setOpen((o) => !o) };
}

// Read-only or interactive 1-5 star rating.
export function Stars({ value = 0, onChange, size = 18 }) {
  return (
    <span className="stars" role={onChange ? 'radiogroup' : 'img'} aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const on = value >= n - 0.5, half = false;
        const star = <LuStar size={size} style={{ fill: on ? '#f59e0b' : half ? 'url(#halfstar)' : 'none', color: on || half ? '#f59e0b' : 'var(--ink-3)' }} />;
        return onChange ? <button key={n} type="button" className="star-btn" role="radio" aria-checked={Math.round(value) === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => onChange(n)}>{star}</button> : <span key={n}>{star}</span>;
      })}
    </span>
  );
}
