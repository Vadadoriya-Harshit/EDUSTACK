import { useState, useEffect } from 'react';
import { LuLibrary } from 'react-icons/lu';
import { api } from '../../lib/api';
import { useConfirm, useToast } from '../../lib/contexts';
import { useAsync, useDebounced, fmtDate, fmtMoney } from '../../lib/hooks';
import { Link } from '../../lib/router';
import { Badge, Button, DataTable, EmptyState, ErrorState, PageHeader, Pagination, SearchBox, Select, SkeletonRows } from '../../components/ui';

export default function AdminCourses() {
  const toast = useToast(); const confirm = useConfirm();
  const [q, setQ] = useState(''); const [status, setStatus] = useState(''); const [sort, setSort] = useState('createdAt:desc'); const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  useEffect(() => { setPage(1); }, [dq, status, sort]);
  const { data, error, loading, reload } = useAsync(() => api.get('/admin/courses', { q: dq, status, sort, page, limit: 12 }), [dq, status, sort, page]);
  const setS = async (c, s) => { try { await api.patch(`/courses/${c._id}/status`, { status: s }); toast.success(`Course ${s}`); reload(); } catch (e) { toast.error(e); } };
  const del = async (c) => { if (await confirm({ title: 'Delete course?', message: `“${c.name}” and all learner data will be permanently removed.`, danger: true, confirmText: 'Delete' })) api.del(`/courses/${c._id}`).then(() => { toast.success('Deleted'); reload(); }).catch(toast.error); };
  return (
    <>
      <PageHeader title="Courses" subtitle="Moderate every course on the platform." />
      <div className="row gap wrap mb"><div className="grow" style={{ minWidth: 220 }}><SearchBox value={q} onChange={setQ} placeholder="Search courses…" /></div><Select value={status} onChange={(e) => setStatus(e.target.value)} style={{ width: 160 }} aria-label="Status"><option value="">Any status</option><option value="published">Published</option><option value="draft">Draft</option><option value="archived">Archived</option></Select></div>
      {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <SkeletonRows n={8} /> : (
        <>
          <DataTable sort={sort} onSort={setSort} rows={data.items} empty={<EmptyState icon={LuLibrary} title="No courses found" />} columns={[
            { key: 'name', header: 'Course', sortable: true, render: (c) => <div><Link to={`/courses/${c._id}`}><b>{c.name}</b></Link><div className="muted tiny">{c.category || 'Uncategorised'} · {c.code}</div></div> },
            { key: 'instructor', header: 'Instructor', render: (c) => (c.instructor ? `${c.instructor.firstName} ${c.instructor.lastName}` : '—') },
            { key: 'enrollmentCount', header: 'Learners', sortable: true },
            { key: 'price', header: 'Price', render: (c) => fmtMoney(c.price) },
            { key: 'status', header: 'Status', render: (c) => <Badge tone={c.status === 'published' ? 'ok' : c.status === 'draft' ? 'warn' : undefined}>{c.status}</Badge> },
            { key: 'createdAt', header: 'Created', sortable: true, render: (c) => fmtDate(c.createdAt) },
            { key: 'x', header: '', render: (c) => <div className="row gap-sm">{c.status === 'published' ? <Button size="sm" variant="ghost" onClick={() => setS(c, 'archived')}>Archive</Button> : <Button size="sm" variant="ghost" onClick={() => setS(c, 'published')}>Publish</Button>}<Button size="sm" variant="ghost" onClick={() => del(c)}>Delete</Button></div> },
          ]} />
          <Pagination meta={data.meta} onPage={setPage} />
        </>)}
    </>
  );
}
