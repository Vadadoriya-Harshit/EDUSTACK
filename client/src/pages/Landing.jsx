import { LuTrophy, LuCalendarDays, LuStickyNote, LuVideo, LuAward, LuChartColumn, LuShieldCheck, LuUsers, LuArrowRight, LuBrain, LuBookOpen, LuTarget, LuMessagesSquare, LuClock } from 'react-icons/lu';
import { Link } from '../lib/router';
import { api } from '../lib/api';
import { useAsync, fmtMoney } from '../lib/hooks';
import { AiMark, Badge } from '../components/ui';
import { LandingHeroArtwork } from '../components/artwork';
import { CourseCard } from './Catalog';

const FEATURES = [
  [LuBrain, 'AI tutor grounded in your course', 'Ask anything and get step-by-step answers with citations to the exact lesson — powered by EduStack AI.'],
  [LuVideo, 'Live classes with attendance', 'Browser-based video classes with chat and automatic attendance tracking. No downloads.'],
  [LuTarget, 'Smart quizzes', 'Server-graded quizzes with attempt limits and explanations. Instructors can draft questions with AI in seconds.'],
  [LuChartColumn, 'Analytics that act', 'Progress, completion and quiz trends — plus early-warning detection of learners who are falling behind.'],
  [LuAward, 'Verifiable certificates', 'Every certificate has a QR code and a public verification page that employers can trust.'],
  [LuShieldCheck, 'Enterprise-grade security', 'httpOnly sessions, role-based access, optional 2FA, rate limiting, audit logs and full input validation.'],
  [LuTrophy, 'Gamified learning', 'Earn XP, level up, keep daily streaks, unlock badges and climb a weekly leaderboard.'],
  [LuStickyNote, 'Study tools', 'Per-lesson notes, AI flashcards and one-click lesson summaries — built for revision.'],
  [LuCalendarDays, 'Smart calendar', 'Live classes and deadlines in one view, with .ics export to Google, Apple or Outlook.'],
];

export default function Landing() {
  const { data } = useAsync(() => api.get('/courses', { limit: 3, sort: 'enrollmentCount:desc' }), []);
  return (
    <>
      <section className="hero">
        <div className="aurora" aria-hidden="true"><i /><i /><i /></div>
        <div className="container hero-grid">
          <div>
            <div className="pill glass"><b>NEW</b> AI tutor with course-grounded answers</div>
            <h1>Learn smarter with an <span className="grad-text">AI tutor</span> that knows your course.</h1>
            <p className="lead">EduStack brings live classes, adaptive quizzes, instant doubt-solving and verified certificates into one beautiful platform — for students, instructors and institutions.</p>
            <div className="row gap wrap"><Link to="/register" className="btn btn-primary btn-lg">Start learning free <LuArrowRight /></Link><Link to="/courses" className="btn btn-ghost btn-lg">Browse courses</Link></div>
            <div className="row gap-lg mt-lg muted small wrap"><span className="row gap-sm"><LuUsers /> Students & instructors</span><span className="row gap-sm"><LuClock /> Live + recorded</span><span className="row gap-sm"><LuShieldCheck /> Secure by design</span></div>
          </div>
          <div className="hero-visual" style={{ position: 'relative' }}>
            <LandingHeroArtwork />
            <div className="mock glass">
              <div className="mock-bar"><i /><i /><i /></div>
              <div className="row between mb"><div><b>Intro to Machine Learning</b><div className="muted tiny">Lesson 4 · Gradient descent</div></div><Badge tone="ok">68% done</Badge></div>
              <div className="progress mb"><i style={{ width: '68%' }} /></div>
              <div className="col gap">
                <div className="bubble me">Why do we subtract the gradient instead of adding it?</div>
                <div className="bubble ai">The gradient points toward the steepest <b>increase</b> of the loss, so moving the opposite way reduces it <span className="cite">S1</span> Think of walking downhill. <span className="cite">S2</span></div>
                <div className="row gap-sm wrap"><Badge tone="brand"><LuBookOpen /> Lesson 4 · Gradient descent</Badge><Badge tone="brand"><LuBookOpen /> Quiz 2 · Explanation</Badge></div>
              </div>
            </div>
            <div className="float-card float-card-a glass"><div className="row gap-sm"><AiMark style={{ color: 'var(--brand)' }} /><b className="small">Quiz generated in 4s</b></div></div>
            <div className="float-card float-card-b glass"><div className="row gap-sm"><LuAward style={{ color: '#f59e0b' }} /><b className="small">Certificate verified ✓</b></div></div>
          </div>
        </div>
      </section>

      <section className="block" id="features">
        <div className="container">
          <div className="section-head"><Badge tone="brand">Features</Badge><h2 style={{ marginTop: 12 }}>Everything a modern classroom needs</h2><p className="muted">Built around the full learning loop: learn, practise, get help, prove it.</p></div>
          <div className="grid g3">{FEATURES.map(([Icon, t, d], idx) => <div key={t} className="card feature card-hover stagger-card" style={{ '--stagger': idx }}><div className="icon"><Icon /></div><h3>{t}</h3><p className="muted" style={{ margin: 0 }}>{d}</p></div>)}</div>
        </div>
      </section>

      <section className="block" style={{ background: 'var(--grad-soft)' }}>
        <div className="container">
          <div className="section-head"><h2>How EduStack works</h2></div>
          <div className="grid g3">
            {[['Enroll', 'Pick a course from the catalog. Free courses start instantly; paid courses use secure checkout.'], ['Learn & practise', 'Watch lessons, join live classes, take quizzes, submit assignments and chat with the AI tutor.'], ['Get certified', 'Finish the course to receive a QR-verified certificate you can share anywhere.']].map(([t, d], i) => <div key={t} className="card"><div className="step-num">0{i + 1}</div><h3>{t}</h3><p className="muted" style={{ margin: 0 }}>{d}</p></div>)}
          </div>
        </div>
      </section>

      {data?.items?.length > 0 && (
        <section className="block">
          <div className="container">
            <div className="row between mb wrap gap"><div><h2 style={{ margin: 0 }}>Popular courses</h2><p className="muted" style={{ margin: 0 }}>Join learners already on EduStack</p></div><Link to="/courses" className="btn btn-ghost">View all <LuArrowRight /></Link></div>
            <div className="auto-grid">{data.items.map((c) => <CourseCard key={c._id} course={c} />)}</div>
          </div>
        </section>
      )}

      <section className="block">
        <div className="container">
          <div className="grid g2">
            <div className="card feature"><div className="icon"><LuUsers /></div><h3>For students</h3><p className="muted">A personal dashboard with progress, upcoming classes and deadlines, smart course recommendations and an always-on AI study partner.</p></div>
            <div className="card feature"><div className="icon"><LuMessagesSquare /></div><h3>For instructors</h3><p className="muted">Build courses, run live sessions, grade work and see which learners need help before they drop out. Export rosters to PDF, Excel or CSV.</p></div>
          </div>
        </div>
      </section>

      <section className="container" style={{ paddingBottom: 40 }}>
        <div className="cta"><h2 style={{ color: '#fff', fontSize: 'clamp(1.6rem,3.4vw,2.4rem)' }}>Ready to learn the smart way?</h2><p style={{ opacity: .9, maxWidth: 520, margin: '0 auto 24px' }}>Create your free account in under a minute.</p><Link to="/register" className="btn btn-lg">Create free account <LuArrowRight /></Link></div>
      </section>
    </>
  );
}
