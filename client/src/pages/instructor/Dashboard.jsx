import { LuLibrary, LuUsers, LuClipboardCheck, LuTrendingUp, LuTriangleAlert, LuArrowRight } from 'react-icons/lu';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/contexts';
import { useAsync } from '../../lib/hooks';
import { Link } from '../../lib/router';
import { Avatar, Badge, Card, EmptyState, ErrorState, PageHeader, Progress, Skeleton, Stat } from '../../components/ui';
import { AreaChart, BarList } from '../../components/charts';

export default function InstructorDashboard() {
  const { user } = useAuth();
  const { data: d, error, reload } = useAsync(() => api.get('/analytics/instructor'), []);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  return (
    <>
      <PageHeader title={`Welcome, ${user.firstName}`} subtitle="How your courses and learners are doing." actions={<Link to="/instructor/courses" className="btn btn-primary">Manage courses</Link>} />
      {!d ? <div className="grid g4">{[1, 2, 3, 4].map((i) => <Skeleton key={i} h={120} r={16} />)}</div> : (
        <>
          <div className="grid g4">
            <Stat icon={LuLibrary} value={d.totals.courses} label="Courses" />
            <Stat icon={LuUsers} value={d.totals.learners} label="Total learners" />
            <Stat icon={LuTrendingUp} value={`${d.totals.averageProgress}%`} label="Avg. progress" />
            <Stat icon={LuClipboardCheck} value={d.totals.pendingGrading} label="Awaiting grading" />
          </div>
          <div className="grid mt" style={{ gridTemplateColumns: '1.6fr 1fr' }}>
            <Card><div className="card-title"><h3>New enrollments · last 30 days</h3></div><AreaChart data={d.enrollmentTrend} empty="No enrollments in the last 30 days" /></Card>
            <Card><div className="card-title"><h3>Completion rate</h3></div><BarList items={d.perCourse.slice(0, 6).map((c) => ({ label: c.name, value: c.completionRate }))} /></Card>
          </div>
          <div className="grid g2 mt">
            <Card>
              <div className="card-title"><h3 className="row gap-sm"><LuTriangleAlert style={{ color: '#d97706' }} /> Learners who need attention</h3><Badge tone="warn">AI-assisted</Badge></div>
              {d.atRisk.length === 0 ? <EmptyState title="Everyone is on track" text="Nobody shows risk signals right now." /> : d.atRisk.map((r) => (
                <Link key={`${r.courseId}${r.student._id}`} to={`/instructor/courses/${r.courseId}`} className="timeline-item" style={{ color: 'inherit', textDecoration: 'none', alignItems: 'center' }}>
                  <div className={`risk ${r.level}`}>{Math.round(r.score * 100)}</div>
                  <div className="grow"><b>{r.student.firstName} {r.student.lastName}</b><div className="muted tiny">{r.courseName} · {r.reasons[0] || 'Slowing down'}</div></div><LuArrowRight className="faint" />
                </Link>))}
            </Card>
            <Card>
              <div className="card-title"><h3>Course performance</h3></div>
              {d.perCourse.length === 0 ? <EmptyState title="No courses yet" action={<Link to="/instructor/courses" className="btn btn-primary btn-sm">Create your first course</Link>} /> : d.perCourse.slice(0, 6).map((c) => (
                <Link key={c._id} to={`/instructor/courses/${c._id}`} className="col" style={{ padding: '10px 0', color: 'inherit', textDecoration: 'none', gap: 6 }}>
                  <div className="row between"><b className="trunc">{c.name}</b><span className="muted small">{c.learners} learners · quiz {c.quizAverage}%</span></div><Progress value={c.averageProgress} />
                </Link>))}
            </Card>
          </div>
        </>
      )}
    </>
  );
}
