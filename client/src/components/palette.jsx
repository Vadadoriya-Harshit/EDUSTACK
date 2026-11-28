import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LuSearch, LuBookOpen, LuCornerDownLeft, LuSun, LuLogOut, LuLayoutDashboard, LuCompass, LuSettings, LuBell, LuCalendarDays, LuTrophy, LuLibrary, LuUsers, LuActivity, LuServer, LuBot } from 'react-icons/lu';
import { api } from '../lib/api';
import { useAuth, useTheme } from '../lib/contexts';
import { useDebounced } from '../lib/hooks';
import { useNavigate } from '../lib/router';
import { cx } from './ui';

const PAGES = {
  student: [['Dashboard', '/dashboard', LuLayoutDashboard], ['My courses', '/my-courses', LuBookOpen], ['Achievements & leaderboard', '/achievements', LuTrophy], ['Calendar', '/calendar', LuCalendarDays]],
  instructor: [['Dashboard', '/instructor', LuLayoutDashboard], ['My courses', '/instructor/courses', LuLibrary], ['Calendar', '/calendar', LuCalendarDays]],
  admin: [['Overview', '/admin', LuLayoutDashboard], ['Users', '/admin/users', LuUsers], ['Courses', '/admin/courses', LuBookOpen], ['Audit log', '/admin/activity', LuActivity], ['System health', '/admin/system', LuServer]],
};

// Global Ctrl/⌘+K launcher: jump to pages, search courses, toggle theme, sign out.
export default function CommandPalette({ open, onClose }) {
  const { user, logout } = useAuth();
  const { toggle } = useTheme();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [courses, setCourses] = useState([]);
  const [idx, setIdx] = useState(0);
  const dq = useDebounced(q, 250);
  const inputRef = useRef();

  useEffect(() => { if (open) { setQ(''); setIdx(0); setTimeout(() => inputRef.current?.focus(), 30); } }, [open]);
  useEffect(() => {
    if (!open || dq.trim().length < 2) { setCourses([]); return undefined; }
    let dead = false;
    api.get('/courses', { q: dq, limit: 5 }).then((d) => { if (!dead) setCourses(d.items || []); }).catch(() => {});
    return () => { dead = true; };
  }, [dq, open]);

  const items = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const pages = [...PAGES[user.role], ['AI Assistant', '/assistant', LuBot], ['Notifications', '/notifications', LuBell], ['Explore courses', '/courses', LuCompass], ['Settings', '/settings', LuSettings]]
      .filter(([l]) => !needle || l.toLowerCase().includes(needle)).map(([label, to, Icon]) => ({ group: 'Go to', label, Icon, run: () => nav(to) }));
    const actions = [{ group: 'Actions', label: 'Toggle light / dark theme', Icon: LuSun, run: toggle }, { group: 'Actions', label: 'Sign out', Icon: LuLogOut, run: async () => { await logout(); nav('/'); } }]
      .filter((a) => !needle || a.label.toLowerCase().includes(needle));
    const cs = courses.map((c) => ({ group: 'Courses', label: c.name, Icon: LuBookOpen, run: () => nav(`/courses/${c._id}`) }));
    return [...cs, ...pages, ...actions];
  }, [q, courses, user.role, nav, toggle, logout]);

  useEffect(() => { setIdx(0); }, [q, courses.length]);
  if (!open) return null;

  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(i + 1, items.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter' && items[idx]) { onClose(); items[idx].run(); }
    else if (e.key === 'Escape') onClose();
  };
  let last = '';
  return createPortal(
    <div className="overlay" onMouseDown={onClose} style={{ alignItems: 'start' }}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Command palette" onMouseDown={(e) => e.stopPropagation()}>
        <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder="Search courses, jump to a page, run an action…" aria-label="Command palette search" />
        <div className="palette-list" role="listbox">
          {items.length === 0 && <p className="muted small" style={{ padding: 16, margin: 0 }}>No results</p>}
          {items.map((it, i) => {
            const head = it.group !== last ? <div className="palette-group">{it.group}</div> : null; last = it.group;
            return <div key={`${it.group}${it.label}${i}`}>{head}<button role="option" aria-selected={i === idx} className={cx('palette-item', i === idx && 'active')} onMouseEnter={() => setIdx(i)} onClick={() => { onClose(); it.run(); }}><it.Icon /><span className="grow trunc">{it.label}</span>{i === idx && <LuCornerDownLeft />}</button></div>;
          })}
        </div>
        <div className="row gap between small faint" style={{ padding: '10px 16px', borderTop: '1px solid var(--line)' }}><span><kbd>↑</kbd> <kbd>↓</kbd> navigate · <kbd>Enter</kbd> open</span><span><kbd>Esc</kbd> close</span></div>
      </div>
    </div>,
    document.body
  );
}
