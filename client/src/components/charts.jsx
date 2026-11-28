// Dependency-free SVG charts that follow the active theme through CSS variables.
import { useId } from 'react';

const PAL = ['#6366f1', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b', '#ef4444'];

export function AreaChart({ data, height = 220, valueKey = 'count', labelKey = 'date', color = '#6366f1', empty = 'No data yet' }) {
  const gid = useId();
  const W = 480, H = height, P = { l: 34, r: 12, t: 14, b: 26 };
  if (!data?.length) return <div className="state muted small" style={{ padding: 40 }}>{empty}</div>;
  const max = Math.max(1, ...data.map((d) => d[valueKey]));
  const x = (i) => P.l + (data.length === 1 ? (W - P.l - P.r) / 2 : (i * (W - P.l - P.r)) / (data.length - 1));
  const y = (v) => P.t + (1 - v / max) * (H - P.t - P.b);
  const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d[valueKey]).toFixed(1)}`).join(' ');
  const area = `${line} L${x(data.length - 1)},${H - P.b} L${x(0)},${H - P.b} Z`;
  const ticks = [0, 0.5, 1].map((t) => Math.round(max * t));
  const step = Math.ceil(data.length / 6);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Trend chart" style={{ width: '100%', height: 'auto' }}>
      <defs><linearGradient id={gid} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".35" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      {ticks.map((t) => <g key={t}><line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeDasharray="4 4" /><text x={P.l - 8} y={y(t) + 4} textAnchor="end" fontSize="12" fill="var(--ink-3)">{t}</text></g>)}
      <path d={area} fill={`url(#${gid})`} /><path d={line} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {data.map((d, i) => <g key={i}><circle cx={x(i)} cy={y(d[valueKey])} r="3.5" fill="var(--surface)" stroke={color} strokeWidth="2"><title>{`${d[labelKey]}: ${d[valueKey]}`}</title></circle>{i % step === 0 && <text x={x(i)} y={H - 6} textAnchor="middle" fontSize="12" fill="var(--ink-3)">{String(d[labelKey]).slice(5)}</text>}</g>)}
    </svg>
  );
}

export function BarList({ items, max = 100, suffix = '%', color }) {
  if (!items?.length) return <div className="muted small">No data yet</div>;
  return <div className="col gap">{items.map((it, i) => <div key={it.label}><div className="row between small"><span className="trunc" style={{ maxWidth: '70%' }}>{it.label}</span><b>{it.value}{suffix}</b></div><div className="progress" style={{ marginTop: 5 }}><i style={{ width: `${Math.min(100, (it.value / max) * 100)}%`, background: color || PAL[i % PAL.length] }} /></div></div>)}</div>;
}

export function Donut({ segments, size = 150, center }) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  const R = 52, C = 2 * Math.PI * R;
  let acc = 0;
  return (
    <div className="row gap-lg wrap">
      <svg width={size} height={size} viewBox="0 0 140 140" role="img" aria-label="Distribution">
        <circle cx="70" cy="70" r={R} fill="none" stroke="var(--surface-2)" strokeWidth="16" />
        {total > 0 && segments.map((s, i) => { const len = (s.value / total) * C; const el = <circle key={s.label} cx="70" cy="70" r={R} fill="none" stroke={s.color || PAL[i % PAL.length]} strokeWidth="16" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-acc} transform="rotate(-90 70 70)" strokeLinecap="butt" />; acc += len; return el; })}
        <text x="70" y="68" textAnchor="middle" fontSize="22" fontWeight="800" fill="var(--ink)" style={{ fontFamily: "var(--display)" }}>{center ?? total}</text>
        <text x="70" y="86" textAnchor="middle" fontSize="10" fill="var(--ink-3)">total</text>
      </svg>
      <div className="col gap-sm">{segments.map((s, i) => <div key={s.label} className="row gap-sm small"><i style={{ width: 10, height: 10, borderRadius: 3, background: s.color || PAL[i % PAL.length] }} />{s.label} <b>{s.value}</b></div>)}</div>
    </div>
  );
}

export function Ring({ value = 0, size = 84, label }) {
  const gid = useId(); const R = 34, C = 2 * Math.PI * R;
  return (
    <svg width={size} height={size} viewBox="0 0 84 84" role="img" aria-label={`${label || 'Progress'} ${value}%`}>
      <defs><linearGradient id={gid} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6366f1" /><stop offset="1" stopColor="#06b6d4" /></linearGradient></defs>
      <circle cx="42" cy="42" r={R} fill="none" stroke="var(--surface-2)" strokeWidth="8" />
      <circle cx="42" cy="42" r={R} fill="none" stroke={`url(#${gid})`} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(value / 100) * C} ${C}`} transform="rotate(-90 42 42)" style={{ transition: 'stroke-dasharray 1s' }} />
      <text x="42" y="47" textAnchor="middle" fontSize="16" fontWeight="800" fill="var(--ink)" style={{ fontFamily: "var(--display)" }}>{value}%</text>
    </svg>
  );
}

export function Sparkline({ values = [], w = 120, h = 34, color = '#6366f1' }) {
  if (values.length < 2) return null;
  const max = Math.max(...values), min = Math.min(...values), span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - ((v - min) / span) * (h - 4) - 2}`).join(' ');
  return <svg width={w} height={h} aria-hidden="true"><polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
