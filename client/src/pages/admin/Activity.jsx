import { useState, useEffect } from 'react';
import { LuActivity } from 'react-icons/lu';
import { api } from '../../lib/api';
import { useAsync, useDebounced, fmtDateTime } from '../../lib/hooks';
import { Badge, DataTable, EmptyState, ErrorState, PageHeader, Pagination, SearchBox, SkeletonRows } from '../../components/ui';

export default function AdminActivity() {
  const [action, setAction] = useState(''); const [page, setPage] = useState(1);
  const da = useDebounced(action);
  useEffect(() => { setPage(1); }, [da]);
  const { data, error, loading, reload } = useAsync(() => api.get('/admin/activity', { action: da, page, limit: 20 }), [da, page]);
  return (
    <>
      <PageHeader title="Audit log" subtitle="An append-only trail of important actions (kept for 180 days)." />
      <div className="mb" style={{ maxWidth: 360 }}><SearchBox value={action} onChange={setAction} placeholder="Filter by action, e.g. course. or auth." /></div>
      {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <SkeletonRows n={8} /> : (
        <>
          <DataTable rows={data.items} empty={<EmptyState icon={LuActivity} title="No activity recorded" />} columns={[
            { key: 'createdAt', header: 'When', render: (r) => fmtDateTime(r.createdAt) },
            { key: 'actor', header: 'Actor', render: (r) => (r.actor ? <span>{r.actor.firstName} {r.actor.lastName} <Badge>{r.actor.role}</Badge></span> : <span className="muted">system</span>) },
            { key: 'action', header: 'Action', render: (r) => <Badge tone="brand">{r.action}</Badge> },
            { key: 'entityType', header: 'Entity', render: (r) => (r.entityType ? `${r.entityType} ${String(r.entityId || '').slice(-6)}` : '—') },
            { key: 'ip', header: 'IP', render: (r) => <span className="muted small">{r.ip || '—'}</span> },
          ]} />
          <Pagination meta={data.meta} onPage={setPage} />
        </>)}
    </>
  );
}
