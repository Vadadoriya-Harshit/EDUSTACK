import { useEffect, useState } from 'react';
import { LuPlus, LuTrash2, LuMessageSquare, LuSearch, LuMenu } from 'react-icons/lu';
import { api } from '../lib/api';
import { useAuth, useConfirm, useToast } from '../lib/contexts';
import { useAsync, useDebounced, timeAgo } from '../lib/hooks';
import { useNavigate, useSearchParams } from '../lib/router';
import { AiMark, Badge, Select, cx } from '../components/ui';
import { ChatView, LANGS, MODES } from '../components/chat';

export default function Assistant() {
  const { user } = useAuth();
  const toast = useToast(); const confirm = useConfirm(); const nav = useNavigate();
  const initial = useSearchParams().get('chat');
  const [chatId, setChatId] = useState(initial || null);
  const [q, setQ] = useState(''); const dq = useDebounced(q, 300);
  const [settings, setSettings] = useState({ mode: 'general', courseId: '', language: '' });
  const [drawer, setDrawer] = useState(false);
  const list = useAsync(() => api.get('/assistant/chats', { q: dq }), [dq]);
  const status = useAsync(() => api.get('/ai/status'), []);
  const courses = useAsync(() => (user.role === 'student' ? api.get('/courses/enrolled').then((d) => d.enrollments.map((e) => e.course)) : api.get('/courses/mine').then((d) => d.courses)), []);
  const active = list.data?.chats.find((c) => c._id === chatId);

  // Selecting a saved chat loads its own mode/course/language.
  useEffect(() => { if (active) setSettings({ mode: active.mode, courseId: active.course || '', language: active.language || '' }); }, [chatId]); // eslint-disable-line react-hooks/exhaustive-deps
  const update = async (patch) => {
    setSettings((s) => ({ ...s, ...patch }));
    if (chatId) { try { await api.patch(`/assistant/chats/${chatId}`, { ...(patch.mode && { mode: patch.mode }), ...(patch.courseId !== undefined && { courseId: patch.courseId || null }), ...(patch.language !== undefined && { language: patch.language }) }); list.reload(); } catch (e) { toast.error(e); } }
  };
  const del = async (c) => { if (!(await confirm({ title: 'Delete this chat?', message: c.title, danger: true, confirmText: 'Delete' }))) return; await api.del(`/assistant/chats/${c._id}`).catch(toast.error); if (c._id === chatId) setChatId(null); list.reload(); };

  return (
    <>
      {status.data && !status.data.configured && <div className="card mb" style={{ background: 'rgba(245,158,11,.1)' }}><span className="small">EduStack AI is not configured yet. Ask your administrator to enable AI services on the server.</span></div>}
      <div className="asst" style={{ position: 'relative' }}>
        <aside className={cx('asst-side', drawer && 'show')}>
          <div style={{ padding: 12 }}>
            <button className="btn btn-primary btn-block" onClick={() => { setChatId(null); setDrawer(false); }}><LuPlus /> New chat</button>
            <div className="search mt"><LuSearch /><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search chats…" aria-label="Search chats" /></div>
          </div>
          <div className="asst-list">
            {list.data?.chats.length === 0 && <p className="muted small" style={{ padding: 12 }}>No chats yet. Start one!</p>}
            {list.data?.chats.map((c) => (
              <div key={c._id} className={cx('asst-item', c._id === chatId && 'active')} role="button" tabIndex={0} onClick={() => { setChatId(c._id); setDrawer(false); }} onKeyDown={(e) => e.key === 'Enter' && setChatId(c._id)}>
                <LuMessageSquare style={{ flex: 'none' }} /><span className="grow" style={{ minWidth: 0 }}><span className="trunc" style={{ display: 'block' }}>{c.title}</span><span className="tiny faint">{timeAgo(c.updatedAt)}</span></span>
                <button className="icon-btn del" aria-label={`Delete chat ${c.title}`} onClick={(e) => { e.stopPropagation(); del(c); }}><LuTrash2 /></button>
              </div>))}
          </div>
        </aside>
        <section className="asst-main">
          <div className="asst-head">
            <button className="icon-btn menu-btn" aria-label="Chat history" onClick={() => setDrawer((d) => !d)}><LuMenu /></button>
            <AiMark style={{ color: 'var(--brand)' }} /><b>EduStack Assistant</b><Badge tone="brand">EduStack AI</Badge>
            <span className="grow" />
            <Select value={settings.mode} onChange={(e) => update({ mode: e.target.value })} style={{ width: 170 }} aria-label="Mode">{MODES.map(([v, l, e]) => <option key={v} value={v}>{e} {l}</option>)}</Select>
            <Select value={settings.courseId} onChange={(e) => update({ courseId: e.target.value })} style={{ width: 190 }} aria-label="Course context"><option value="">No course context</option>{courses.data?.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</Select>
            <Select value={settings.language} onChange={(e) => update({ language: e.target.value })} style={{ width: 150 }} aria-label="Reply language">{LANGS.map((l) => <option key={l} value={l}>{l || 'Auto language'}</option>)}</Select>
          </div>
          <ChatView chatId={chatId} settings={settings} onChatId={(id) => { setChatId(id); setTimeout(list.reload, 1500); }} />
        </section>
      </div>
    </>
  );
}
