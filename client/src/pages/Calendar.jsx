import { useMemo, useState } from 'react';
import { LuChevronLeft, LuChevronRight, LuDownload, LuVideo, LuFileText, LuCalendarDays } from 'react-icons/lu';
import { api } from '../lib/api';
import { useAuth, useToast } from '../lib/contexts';
import { useAsync, fmtDateTime } from '../lib/hooks';
import { useNavigate } from '../lib/router';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Skeleton } from '../components/ui';

const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function Calendar() {
  const { user } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  const { data, error, reload } = useAsync(() => api.get('/analytics/calendar'), []);

  const byDay = useMemo(() => {
    const m = {};
    (data?.events || []).forEach((e) => { (m[key(new Date(e.start))] ||= []).push(e); });
    return m;
  }, [data]);

  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7; // week starts Monday
  const days = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => new Date(cursor.getFullYear(), cursor.getMonth(), i + 1))];
  const today = key(new Date());
  const open = (e) => nav(user.role === 'student' ? `/learn/${e.courseId}` : `/instructor/courses/${e.courseId}`);
  const upcoming = (data?.events || []).filter((e) => new Date(e.start) >= new Date(Date.now() - 36e5)).slice(0, 8);

  if (error) return <ErrorState error={error} onRetry={reload} />;
  return (
    <>
      <PageHeader title="Calendar" subtitle="Live classes and assignment deadlines in one place." actions={<Button variant="ghost" icon={LuDownload} onClick={() => api.download('/analytics/calendar.ics', 'edustack.ics').then(() => toast.success('Calendar file downloaded. Import it into Google, Apple or Outlook calendar.')).catch(toast.error)}>Export .ics</Button>} />
      {!data ? <Skeleton h={420} r={16} /> : (
        <div className="grid" style={{ gridTemplateColumns: '2.2fr 1fr' }}>
          <Card>
            <div className="row between mb">
              <h3 style={{ margin: 0 }}>{cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3>
              <div className="row gap-sm"><Button size="sm" variant="ghost" icon={LuChevronLeft} aria-label="Previous month" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))} /><Button size="sm" variant="ghost" onClick={() => { const d = new Date(); d.setDate(1); setCursor(d); }}>Today</Button><Button size="sm" variant="ghost" icon={LuChevronRight} aria-label="Next month" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))} /></div>
            </div>
            <div className="cal">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="cal-h">{d}</div>)}
              {cells.map((d, i) => d ? (
                <div key={i} className={`cal-d ${key(d) === today ? 'today' : ''}`}><b>{d.getDate()}</b>
                  {(byDay[key(d)] || []).slice(0, 3).map((e) => <button key={e.uid} className={`cal-e ${e.kind}`} title={`${e.title} · ${e.course}`} onClick={() => open(e)}>{e.title}</button>)}
                  {(byDay[key(d)] || []).length > 3 && <span className="tiny faint">+{byDay[key(d)].length - 3} more</span>}
                </div>) : <div key={i} />)}
            </div>
          </Card>
          <Card>
            <div className="card-title"><h3>Coming up</h3><Badge tone="brand">{upcoming.length}</Badge></div>
            {upcoming.length === 0 ? <EmptyState icon={LuCalendarDays} title="Nothing scheduled" text="New classes and deadlines will appear here." /> : upcoming.map((e) => (
              <button key={e.uid} className="timeline-item" style={{ width: '100%', background: 'none', border: 0, borderTop: '1px solid var(--line)', textAlign: 'left', cursor: 'pointer', color: 'inherit', font: 'inherit' }} onClick={() => open(e)}>
                {e.kind === 'live' ? <LuVideo style={{ color: 'var(--brand)' }} /> : <LuFileText style={{ color: '#d97706' }} />}
                <span className="grow"><b>{e.title.replace(/^(Live|Due): /, '')}</b><div className="muted tiny">{e.course}</div></span><span className="small">{fmtDateTime(e.start)}</span>
              </button>))}
          </Card>
        </div>)}
    </>
  );
}
