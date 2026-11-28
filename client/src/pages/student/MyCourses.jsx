import { useState } from 'react';
import { LuBookOpen, LuPlay, LuAward } from 'react-icons/lu';
import { api } from '../../lib/api';
import { useAsync } from '../../lib/hooks';
import { Link } from '../../lib/router';
import { Badge, Card, Chips, EmptyState, ErrorState, PageHeader, Progress, SkeletonCards } from '../../components/ui';

export default function MyCourses() {
  const { data, error, loading, reload } = useAsync(() => api.get('/courses/enrolled'), []);
  const [f, setF] = useState('all');
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const list = (data?.enrollments || []).filter((e) => f === 'all' || (f === 'completed' ? e.status === 'completed' : e.status !== 'completed'));
  return (
    <>
      <PageHeader title="My courses" subtitle="Pick up where you left off." actions={<Link to="/courses" className="btn btn-ghost">Find more courses</Link>} />
      <div className="mb"><Chips value={f} onChange={setF} options={[{ value: 'all', label: 'All' }, { value: 'active', label: 'In progress' }, { value: 'completed', label: 'Completed' }]} /></div>
      {loading && !data ? <SkeletonCards n={3} /> : list.length === 0 ? (
        <EmptyState icon={LuBookOpen} title={f === 'all' ? 'You have not enrolled yet' : 'No courses here'} text="Explore the catalog and start learning." action={<Link to="/courses" className="btn btn-primary">Browse courses</Link>} />
      ) : (
        <div className="auto-grid">{list.map((e) => (
          <Card key={e._id} hover className="col gap">
            <div className="row between"><Badge tone={e.status === 'completed' ? 'ok' : e.status === 'blocked' ? 'bad' : 'brand'}>{e.status === 'completed' ? <><LuAward /> Completed</> : e.status}</Badge><span className="small muted">Grade: <b>{e.grade}</b></span></div>
            <h3 style={{ margin: 0 }}>{e.course.name}</h3>
            <span className="muted small">{e.course.instructor?.firstName} {e.course.instructor?.lastName} · {e.course.category}</span>
            <div><div className="row between small"><span className="muted">Progress</span><b>{e.progressPct}%</b></div><div style={{ marginTop: 6 }}><Progress value={e.progressPct} /></div></div>
            <Link to={`/learn/${e.course._id}`} className="btn btn-soft btn-block"><LuPlay /> {e.progressPct ? 'Continue' : 'Start'}</Link>
          </Card>))}</div>
      )}
    </>
  );
}
