import { useState } from 'react';
import { LuBell, LuCheck, LuAward, LuVideo, LuFileText, LuUserPlus, LuInfo, LuTarget } from 'react-icons/lu';
import { api } from '../lib/api';
import { useNavigate } from '../lib/router';
import { useAsync, timeAgo } from '../lib/hooks';
import { AiMark, Button, Card, EmptyState, ErrorState, PageHeader, Pagination, SkeletonRows, Badge } from '../components/ui';

const ICON = { enrollment: LuUserPlus, quiz: LuTarget, assignment: LuFileText, live: LuVideo, certificate: LuAward, ai: AiMark, system: LuInfo };

export default function Notifications() {
  const [page, setPage] = useState(1);
  const nav = useNavigate();
  const { data, error, loading, reload } = useAsync(() => api.get('/users/me/notifications', { page, limit: 15 }), [page]);
  return (
    <>
      <PageHeader title="Notifications" subtitle="Everything that needs your attention." actions={<Button variant="ghost" icon={LuCheck} onClick={() => api.patch('/users/me/notifications/read-all').then(reload)}>Mark all read</Button>} />
      <Card style={{ padding: 8 }}>
        {loading && !data ? <SkeletonRows /> : error ? <ErrorState error={error} onRetry={reload} /> : data.items.length === 0 ? <EmptyState icon={LuBell} title="You are all caught up" text="New enrollments, grades and live classes will show up here." /> : (
          data.items.map((n) => { const Icon = ICON[n.type] || LuInfo; return (
            <button key={n._id} className="lesson" style={{ padding: 14 }} onClick={async () => { await api.patch(`/users/me/notifications/${n._id}/read`); n.link ? nav(n.link) : reload(); }}>
              <span className="avatar" style={{ background: n.readAt ? 'var(--surface-2)' : undefined, color: n.readAt ? 'var(--ink-3)' : undefined }}><Icon /></span>
              <span className="col grow"><b>{n.title}</b><span className="muted small">{n.body}</span></span>
              <span className="faint tiny">{timeAgo(n.createdAt)}</span>{!n.readAt && <Badge tone="brand">new</Badge>}
            </button>); })
        )}
      </Card>
      {data && <Pagination meta={data.meta} onPage={setPage} />}
    </>
  );
}
