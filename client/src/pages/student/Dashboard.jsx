import { useState } from 'react';
import { LuRoute, LuDumbbell, LuCheck, LuBookOpen, LuTrophy, LuTarget, LuFlame, LuZap, LuVideo, LuFileText, LuArrowRight, LuCompass } from 'react-icons/lu';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/contexts';
import { useAsync, fmtDateTime } from '../../lib/hooks';
import { Link } from '../../lib/router';
import { useToast } from '../../lib/contexts';
import { AiMark, Button, Input, Modal, Badge, Card, EmptyState, ErrorState, PageHeader, Progress, Skeleton, Stat } from '../../components/ui';
import { AreaChart, Ring } from '../../components/charts';
import { CourseCard } from '../Catalog';

function GameCard() {
  const { data: g } = useAsync(() => api.get('/gamification/me'), []);
  if (!g) return <Skeleton h={120} r={16} />;
  return (
    <Link to="/achievements" style={{ color: 'inherit', textDecoration: 'none' }}>
      <Card hover className="row gap-lg wrap" style={{ background: 'var(--grad-soft)' }}>
        <Ring value={g.pct} size={84} label="Level progress" />
        <div className="grow" style={{ minWidth: 200 }}>
          <div className="row gap-sm"><h3 style={{ margin: 0 }}>Level {g.level}</h3><Badge tone="brand"><LuZap /> {g.xp} XP</Badge></div>
          <div className="xpbar mt"><i style={{ width: `${g.pct}%` }} /></div>
          <span className="muted tiny">{g.needed - g.current} XP to level {g.level + 1}</span>
        </div>
        <div className="streak"><LuFlame size={20} /> {g.streak}-day streak</div>
        <span className="row gap-sm small" style={{ color: 'var(--brand)', fontWeight: 600 }}>{g.badges.filter((b) => b.earnedAt).length}/{g.badges.length} badges <LuArrowRight /></span>
      </Card>
    </Link>
  );
}

function AiTools() {
  const toast = useToast();
  const [goal, setGoal] = useState('');
  const [path, setPath] = useState(null);
  const [busy, setBusy] = useState(false);
  const [prac, setPrac] = useState(null);
  const [pbusy, setPbusy] = useState(false);
  const findPath = async (e) => { e.preventDefault(); setBusy(true); try { setPath(await api.post('/ai/learning-path', { goal })); } catch (er) { toast.error(er); } finally { setBusy(false); } };
  const practice = async () => { setPbusy(true); try { setPrac(await api.post('/ai/practice', {})); } catch (er) { toast.error(er); } finally { setPbusy(false); } };
  return (
    <div className="grid g2 mt">
      <Card>
        <div className="card-title"><h3 className="row gap-sm"><LuRoute style={{ color: 'var(--brand)' }} /> AI learning path</h3><Badge tone="brand">new</Badge></div>
        <form className="row gap" onSubmit={findPath}><Input value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="e.g. Become a full-stack developer" required minLength={3} maxLength={300} aria-label="Your goal" /><Button type="submit" loading={busy}>Plan</Button></form>
        {path && <div className="mt"><p className="muted small">{path.summary}</p>{path.steps.map((st, i) => <Link key={st.courseId} to={st.enrolled ? `/learn/${st.courseId}` : `/courses/${st.courseId}`} className="timeline-item" style={{ color: 'inherit', textDecoration: 'none', alignItems: 'center' }}><span className="risk low" style={{ width: 34, height: 34 }}>{i + 1}</span><span className="grow"><b>{st.name}</b><div className="muted tiny">{st.why}</div></span><span className="small muted">{st.weeks}w</span>{st.enrolled && <Badge tone="ok">enrolled</Badge>}</Link>)}</div>}
        {!path && <p className="muted tiny" style={{ margin: '10px 0 0' }}>Tell the AI your goal and it builds an ordered path from the courses available here.</p>}
      </Card>
      <Card>
        <div className="card-title"><h3 className="row gap-sm"><LuDumbbell style={{ color: 'var(--brand)' }} /> Daily AI practice</h3><Badge tone="brand">new</Badge></div>
        <p className="muted small" style={{ margin: '0 0 12px' }}>Five fresh questions from the lessons you studied most recently. Ungraded, just for revision.</p>
        <Button icon={LuZap} loading={pbusy} onClick={practice}>Start today's practice</Button>
      </Card>
      {prac && <Practice data={prac} onClose={() => setPrac(null)} />}
    </div>
  );
}

function Practice({ data, onClose }) {
  const [i, setI] = useState(0);
  const [pick, setPick] = useState(null);
  const [score, setScore] = useState(0);
  const done = i >= data.questions.length;
  const q = data.questions[i];
  const choose = (n) => { if (pick !== null) return; setPick(n); if (n === q.correctIndex) setScore((x) => x + 1); };
  return (
    <Modal title={`Practice · ${data.course.name}`} onClose={onClose}>
      {!done ? (<>
        <div className="row between mb"><Badge tone="brand">Question {i + 1} / {data.questions.length}</Badge><span className="muted tiny">{data.lessons.join(' · ')}</span></div>
        <h3>{q.question}</h3>
        {q.options.map((o, n) => <button key={n} className={`option ${pick === null ? '' : n === q.correctIndex ? 'right' : n === pick ? 'wrong' : ''}`} onClick={() => choose(n)}>{pick !== null && n === q.correctIndex ? <LuCheck /> : null}{o}</button>)}
        {pick !== null && <><p className="muted small">💡 {q.explanation}</p><div className="row end"><Button onClick={() => { setI(i + 1); setPick(null); }}>{i + 1 < data.questions.length ? 'Next' : 'Finish'}</Button></div></>}
      </>) : <div className="state"><div className="orb"><LuTrophy /></div><h3>You scored {score} / {data.questions.length}</h3><p className="muted">{score === data.questions.length ? 'Perfect! Your recall is great.' : 'Revisit those lessons or ask the AI tutor about the ones you missed.'}</p><Button onClick={onClose}>Done</Button></div>}
    </Modal>
  );
}

const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

export default function StudentDashboard() {
  const { user } = useAuth();
  const a = useAsync(() => api.get('/analytics/student'), []);
  const r = useAsync(() => api.get('/ai/recommendations'), []);

  if (a.error) return <ErrorState error={a.error} onRetry={a.reload} />;
  const d = a.data;
  return (
    <>
      <PageHeader title={`${greet()}, ${user.firstName} 👋`} subtitle="Here is what is happening in your learning today." actions={<Link to="/courses" className="btn btn-primary"><LuCompass /> Explore courses</Link>} />
      {!d ? <div className="grid g4">{[1, 2, 3, 4].map((i) => <Skeleton key={i} h={120} r={16} />)}</div> : (
        <>
          <div className="grid g4">
            <Stat icon={LuBookOpen} value={d.totals.enrolled} label="Enrolled courses" />
            <Stat icon={LuTrophy} value={d.totals.completed} label="Completed" />
            <Stat icon={LuTarget} value={`${d.totals.quizAverage}%`} label="Recent quiz average" />
            <Stat icon={LuFlame} value={d.activeDays.length} label="Active days (30d)" />
          </div>
          <div className="mt"><GameCard /></div>
          <AiTools />
          <div className="grid mt" style={{ gridTemplateColumns: '2fr 1fr' }}>
            <Card>
              <div className="card-title"><h3>Continue learning</h3><Link to="/my-courses" className="small">All courses <LuArrowRight style={{ verticalAlign: -2 }} /></Link></div>
              {d.continueLearning.length === 0 ? <EmptyState icon={LuBookOpen} title="Nothing in progress" text="Enroll in a course to see it here." action={<Link to="/courses" className="btn btn-primary btn-sm">Browse courses</Link>} /> : (
                <div className="col gap">{d.continueLearning.map((c) => (
                  <Link key={c.courseId} to={`/learn/${c.courseId}`} className="row gap card-hover" style={{ padding: 14, borderRadius: 14, border: '1px solid var(--line)', color: 'inherit', textDecoration: 'none' }}>
                    <Ring value={c.progressPct} size={64} /><div className="grow"><b>{c.name}</b><div className="muted small">Resume where you left off</div></div><LuArrowRight />
                  </Link>))}</div>
              )}
            </Card>
            <Card>
              <div className="card-title"><h3>Quiz performance</h3></div>
              <AreaChart data={d.recentQuizzes.map((q, i) => ({ date: `0-${i + 1}`, count: q.percentage }))} height={180} color="#8b5cf6" empty="Take a quiz to see your trend" />
            </Card>
          </div>
          <div className="grid g2 mt">
            <Card>
              <div className="card-title"><h3>Upcoming live classes</h3><Badge tone="brand"><LuVideo /> Live</Badge></div>
              {d.upcomingLive.length === 0 ? <p className="muted small">No classes scheduled.</p> : d.upcomingLive.map((l) => <Link key={l._id} to={`/learn/${l.courseId}`} className="timeline-item" style={{ color: 'inherit', textDecoration: 'none' }}><LuVideo style={{ color: 'var(--brand)' }} /><span className="grow"><b>{l.title}</b><div className="muted tiny">{l.courseName}</div></span><span className="small">{fmtDateTime(l.scheduledAt)}</span></Link>)}
            </Card>
            <Card>
              <div className="card-title"><h3>Assignments due soon</h3><Badge tone="warn"><LuFileText /> Due</Badge></div>
              {d.dueSoon.length === 0 ? <p className="muted small">Nothing due. Nice work!</p> : d.dueSoon.map((x) => <Link key={x._id} to={`/learn/${x.courseId}`} className="timeline-item" style={{ color: 'inherit', textDecoration: 'none' }}><LuFileText style={{ color: '#d97706' }} /><span className="grow"><b>{x.title}</b><div className="muted tiny">{x.courseName}</div></span><span className="small">{fmtDateTime(x.dueDate)}</span></Link>)}
            </Card>
          </div>
        </>
      )}
      {r.data?.courses?.length > 0 && (
        <div className="mt-lg">
          <div className="row gap-sm mb"><AiMark style={{ color: 'var(--brand)' }} /><h2 style={{ margin: 0 }}>Recommended for you</h2></div>
          <div className="auto-grid">{r.data.courses.slice(0, 3).map((c) => <div key={c._id}><CourseCard course={{ ...c, instructor: { name: `${c.instructor?.firstName || ''} ${c.instructor?.lastName || ''}` } }} /><div className="tiny faint" style={{ padding: '6px 4px' }}><AiMark style={{ verticalAlign: -2 }} /> {c.reason}</div></div>)}</div>
        </div>
      )}
    </>
  );
}
