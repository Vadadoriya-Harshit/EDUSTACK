import { useEffect, useRef, useState } from 'react';
import {
  LuLayoutDashboard, LuBookOpen, LuCompass, LuSettings, LuBell, LuSun, LuMoon, LuMonitor, LuPalette, LuMenu, LuLogOut, LuUsers, LuActivity,
  LuServer, LuSearch, LuLibrary, LuChartColumn, LuCheck, LuTrophy, LuCalendarDays, LuCommand, LuBot, LuVolume2, LuVolumeX,
} from 'react-icons/lu';
import { Link, useNavigate, useRouter } from '../lib/router';
import { useAuth, useTheme } from '../lib/contexts';
import { api } from '../lib/api';
import { timeAgo } from '../lib/hooks';
import { isSoundEnabled, setSoundEnabled, sound, subscribeSound } from '../lib/sound';
import { THEME_PRESETS } from '../lib/themes';
import { AiMark, Avatar, Badge, BrandMark, Button, cx } from './ui';
import CommandPalette from './palette';
import AssistantWidget from './widget';

export { BrandMark };

export const Logo = ({ to = '/' }) => (
  <Link to={to} className="brand">
    <span className="brand-mark"><BrandMark /></span>
    <span>Edu<span className="brand-accent">Stack</span></span>
  </Link>
);

export const homeFor = (role) => (role === 'admin' ? '/admin' : role === 'instructor' ? '/instructor' : '/dashboard');

const NAV = {
  student: [
    { label: 'Learn', items: [['/dashboard', 'Dashboard', LuLayoutDashboard], ['/my-courses', 'My courses', LuBookOpen], ['/assistant', 'AI Assistant', LuBot], ['/achievements', 'Achievements', LuTrophy], ['/calendar', 'Calendar', LuCalendarDays], ['/courses', 'Explore', LuCompass]] },
  ],
  instructor: [
    { label: 'Teach', items: [['/instructor', 'Dashboard', LuLayoutDashboard], ['/instructor/courses', 'My courses', LuLibrary], ['/calendar', 'Calendar', LuCalendarDays], ['/assistant', 'AI Assistant', LuBot], ['/courses', 'Public catalog', LuCompass]] },
  ],
  admin: [
    { label: 'Administration', items: [['/admin', 'Overview', LuChartColumn], ['/admin/users', 'Users', LuUsers], ['/admin/courses', 'Courses', LuBookOpen], ['/admin/activity', 'Audit log', LuActivity], ['/admin/system', 'System health', LuServer], ['/assistant', 'AI Assistant', LuBot]] },
  ],
};

function Notifications() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState({ items: [], unread: 0 });
  const nav = useNavigate();
  const ref = useRef();
  const load = () => api.get('/users/me/notifications', { limit: 6 }).then(setData).catch(() => {});
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, []);
  useEffect(() => {
    const off = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', off);
    return () => document.removeEventListener('mousedown', off);
  }, []);
  return (
    <div ref={ref} className="nav-pop-wrap">
      <button className="icon-btn" aria-label={`Notifications (${data.unread} unread)`} onClick={() => setOpen((o) => !o)}>
        <LuBell />{data.unread > 0 && <span className="dot">{data.unread > 9 ? '9+' : data.unread}</span>}
      </button>
      {open && (
        <div className="dropdown notif-drop">
          <div className="row between" style={{ padding: '6px 10px 10px' }}>
            <b>Notifications</b>
            <button className="btn btn-sm btn-ghost" onClick={() => api.patch('/users/me/notifications/read-all').then(load)}><LuCheck /> Mark all read</button>
          </div>
          {data.items.length === 0 && <p className="muted small" style={{ padding: 14, margin: 0 }}>You are all caught up.</p>}
          {data.items.map((n) => (
            <button key={n._id} className="item" onClick={() => { setOpen(false); api.patch(`/users/me/notifications/${n._id}/read`).then(load); if (n.link) nav(n.link); }}>
              <span className="col grow"><span className="row between"><b className="small">{n.title}</b>{!n.readAt && <Badge tone="brand">new</Badge>}</span><span className="muted tiny trunc">{n.body}</span><span className="faint tiny">{timeAgo(n.createdAt)}</span></span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef();
  useEffect(() => {
    const off = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', off);
    return () => document.removeEventListener('mousedown', off);
  }, []);
  return (
    <div ref={ref} className="nav-pop-wrap">
      <button className="icon-btn" style={{ width: 'auto', padding: '0 4px', gap: 8, display: 'flex' }} aria-label="Account menu" onClick={() => setOpen((o) => !o)}><Avatar name={user.fullName} src={user.avatarUrl} /></button>
      {open && (
        <div className="dropdown">
          <div className="row gap" style={{ padding: 10 }}><Avatar name={user.fullName} src={user.avatarUrl} /><div className="col" style={{ minWidth: 0 }}><b className="trunc">{user.fullName}</b><span className="muted tiny trunc">{user.email}</span><Badge tone="brand" className="mt" >{user.role}</Badge></div></div>
          <hr className="divider" style={{ margin: '6px 0' }} />
          <button className="item" onClick={() => { setOpen(false); nav('/settings'); }}><LuSettings /> Settings</button>
          <button className="item" onClick={() => { setOpen(false); nav('/notifications'); }}><LuBell /> All notifications</button>
          <button className="item" onClick={async () => { await logout(); nav('/'); }}><LuLogOut /> Sign out</button>
        </div>
      )}
    </div>
  );
}

export function SoundToggle() {
  const [on, setOn] = useState(isSoundEnabled);
  useEffect(() => subscribeSound(setOn), []);
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label={on ? 'Mute UI sounds' : 'Enable UI sounds'}
      title={on ? 'UI sounds on' : 'UI sounds muted'}
      onClick={() => {
        const next = !on;
        setSoundEnabled(next);
        if (next) sound.toggle(true);
      }}
    >
      {on ? <LuVolume2 /> : <LuVolumeX />}
    </button>
  );
}

export function ThemeToggle() {
  const { toggle } = useTheme();
  return <button className="icon-btn" aria-label="Toggle light/dark theme" onClick={() => { toggle(); sound.toggle(document.documentElement.dataset.theme === 'dark'); }}><LuSun className="theme-sun" /><LuMoon className="theme-moon" style={{ display: 'none' }} /></button>;
}

export function ThemeMenu() {
  const { theme, setTheme, palette, setPalette } = useTheme();
  const { user, setUser } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef();
  useEffect(() => {
    const off = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', off);
    return () => document.removeEventListener('mousedown', off);
  }, []);

  const syncPref = (patch) => {
    if (!user) return;
    api.patch('/users/me', { preferences: patch }).then((d) => setUser(d.user)).catch(() => {});
  };

  return (
    <div ref={ref} className="nav-pop-wrap">
      <button className="icon-btn" aria-label="Customize theme colors" title="Theme & colors" onClick={() => setOpen((o) => !o)}><LuPalette /></button>
      {open && (
        <div className="dropdown theme-pop">
          <div className="row between mb" style={{ marginBottom: 8 }}>
            <b className="small">Theme & Colors</b>
            <div className="row gap-sm">
              {[['light', LuSun, 'Light'], ['dark', LuMoon, 'Dark'], ['system', LuMonitor, 'System']].map(([m, Icon, lbl]) => (
                <button key={m} type="button" className="icon-btn" aria-label={lbl} title={lbl} style={{ width: 28, height: 28, fontSize: 14, background: theme === m ? 'var(--grad-soft)' : undefined, color: theme === m ? 'var(--brand)' : undefined }} onClick={() => { sound.tap(); setTheme(m); syncPref({ theme: m }); }}>
                  <Icon />
                </button>
              ))}
            </div>
          </div>
          <div className="swatch-grid">
            {THEME_PRESETS.map((p) => (
              <button key={p.id} type="button" className={cx('swatch-btn', palette === p.id && 'sel')} onClick={() => { sound.tap(); setPalette(p.id); syncPref({ palette: p.id }); }}>
                <span className="swatch-circle" style={{ background: `linear-gradient(135deg, ${p.brand}, ${p.brand2}, ${p.brand3})` }}>
                  {palette === p.id && <LuCheck />}
                </span>
                <span className="trunc" style={{ maxWidth: '100%' }}>{p.name.split(' ')[0]}</span>
              </button>
            ))}
          </div>
          {user && (
            <button type="button" className="btn btn-soft btn-sm btn-block" onClick={() => { setOpen(false); nav('/settings?tab=appearance'); }}>
              Custom color studio →
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function AppShell({ children }) {
  const { user } = useAuth();
  const { pathname } = useRouter();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [pal, setPal] = useState(false);
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    const k = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPal((p) => !p); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  return (
    <div className="shell">
      <aside className={cx('sidebar', open && 'open')} aria-label="Main navigation">
        <Logo to={homeFor(user.role)} />
        {NAV[user.role].map((g) => (
          <div key={g.label}>
            <div className="nav-label">{g.label}</div>
            {g.items.map(([to, label, Icon]) => {
              const active = to === pathname || (to.length > 11 && pathname.startsWith(`${to}/`)) || (to === '/my-courses' && pathname.startsWith('/learn'));
              return <Link key={to} to={to} className={cx('nav-item', active && 'active')} aria-current={active ? 'page' : undefined}><Icon />{label}</Link>;
            })}
          </div>
        ))}
        <div><div className="nav-label">Account</div><Link to="/settings" className={cx('nav-item', pathname === '/settings' && 'active')}><LuSettings />Settings</Link></div>
        <div className="sidebar-foot">
          {user.role === 'student' && (
            <div className="ai-promo"><b className="row gap-sm"><AiMark /> AI Tutor</b><p>Ask questions about any enrolled course and get answers with citations.</p><Button variant="ghost" size="sm" style={{ background: '#fff', color: '#4338ca', border: 0 }} onClick={() => nav('/my-courses')}>Open a course</Button></div>
          )}
        </div>
      </aside>
      <div className={cx('scrim', open && 'show')} onClick={() => setOpen(false)} />
      <div className="main">
        <header className="topbar glass">
          <button className="icon-btn menu-btn" aria-label="Open menu" onClick={() => setOpen(true)}><LuMenu /></button>
          <form className="search grow" style={{ maxWidth: 420 }} role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) nav(`/courses?q=${encodeURIComponent(q.trim())}`); }}>
            <LuSearch /><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search courses…" aria-label="Search courses" />
          </form>
          <div className="grow" />
          <button className="btn btn-ghost btn-sm cmd-btn" onClick={() => setPal(true)} aria-label="Open command palette"><LuCommand /> <span className="small cmd-label">Quick actions</span> <kbd>Ctrl K</kbd></button>
          <SoundToggle /><ThemeMenu /><ThemeToggle /><Notifications /><UserMenu />
        </header>
        <main className="content" id="main">{children}</main>
        <CommandPalette open={pal} onClose={() => setPal(false)} />
        <AssistantWidget />
      </div>
    </div>
  );
}

export function PublicLayout({ children }) {
  const { user } = useAuth();
  return (
    <>
      <header className="pubnav">
        <div className="inner glass">
          <Logo />
          <nav><Link to="/courses">Courses</Link><Link to="/#features">Features</Link><Link to="/verify">Verify certificate</Link></nav>
          <div className="grow" />
          <div className="row gap-sm pub-utils">
            <span className="pub-extra"><SoundToggle /></span>
            <ThemeMenu />
            <span className="pub-extra"><ThemeToggle /></span>
          </div>
          {user ? <Link to={homeFor(user.role)} className="btn btn-primary btn-sm pub-dash">Open dashboard</Link> : <div className="row gap-sm pub-cta"><Link to="/login" className="btn btn-ghost btn-sm">Sign in</Link><Link to="/register" className="btn btn-primary btn-sm">Get started</Link></div>}
        </div>
      </header>
      <main>{children}</main>
      <footer className="footer"><div className="container row between wrap gap"><span>© {new Date().getFullYear()} EduStack. Built for modern learning.</span><span>AI tutor · Live classes · Verified certificates</span></div></footer>
    </>
  );
}
