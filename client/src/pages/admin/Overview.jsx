import { LuUsers, LuLibrary, LuGraduationCap, LuTarget, LuActivity } from 'react-icons/lu';
import { api } from '../../lib/api';
import { useAsync } from '../../lib/hooks';
import { Card, ErrorState, PageHeader, Skeleton, Stat } from '../../components/ui';
import { AreaChart, BarList, Donut } from '../../components/charts';

export default function AdminOverview() {
  const { data: d, error, reload } = useAsync(() => api.get('/admin/stats'), []);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const totalUsers = d ? Object.values(d.users).reduce((a, b) => a + b, 0) : 0;
  return (
    <>
      <PageHeader title="Platform overview" subtitle="Live metrics across the whole platform." />
      {!d ? <div className="grid g4">{[1, 2, 3, 4].map((i) => <Skeleton key={i} h={120} r={16} />)}</div> : (
        <>
          <div className="grid g4">
            <Stat icon={LuUsers} value={totalUsers} label="Total users" />
            <Stat icon={LuActivity} value={d.activeUsers7d} label="Active in last 7 days" />
            <Stat icon={LuLibrary} value={(d.courses.published || 0)} label={`Published courses (${d.courses.draft || 0} drafts)`} />
            <Stat icon={LuTarget} value={`${d.averageQuizScore}%`} label={`Avg quiz score · ${d.quizAttempts} attempts`} />
          </div>
          <div className="grid mt" style={{ gridTemplateColumns: '1.6fr 1fr' }}>
            <Card><div className="card-title"><h3>New sign-ups · last 30 days</h3></div><AreaChart data={d.signupsLast30Days} color="#06b6d4" empty="No sign-ups in the last 30 days" /></Card>
            <Card><div className="card-title"><h3>Users by role</h3></div><Donut center={totalUsers} segments={[{ label: 'Students', value: d.users.student || 0 }, { label: 'Instructors', value: d.users.instructor || 0 }, { label: 'Admins', value: d.users.admin || 0 }]} /></Card>
          </div>
          <Card className="mt"><div className="card-title"><h3>Top courses by enrollment</h3><span className="muted small">{d.enrollments} total enrollments</span></div>
            <BarList items={d.topCourses.map((c) => ({ label: c.name, value: c.enrollmentCount }))} max={Math.max(1, ...d.topCourses.map((c) => c.enrollmentCount))} suffix="" /></Card>
        </>
      )}
    </>
  );
}
