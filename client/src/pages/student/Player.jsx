import { useEffect, useMemo, useRef, useState } from 'react';
import {
  LuPlay, LuCheck, LuTarget, LuFileText, LuVideo, LuMessagesSquare, LuSend, LuAward, LuClock, LuCalendarClock, LuLink, LuNotebookPen, LuRotateCcw, LuBot,
  LuStickyNote, LuMegaphone, LuLayers, LuLightbulb, LuPlus, LuTrash2,
} from 'react-icons/lu';
import { api } from '../../lib/api';
import { connectSocket } from '../../lib/socket';
import { useAuth, useConfirm, useToast } from '../../lib/contexts';
import { useAsync, fmtDateTime, timeAgo } from '../../lib/hooks';
import { Link, Redirect, useNavigate, useSearchParams } from '../../lib/router';
import { AiMark, Badge, Button, Card, EmptyState, ErrorState, Field, Input, Markdown, Modal, Progress, Skeleton, Tabs, Textarea, cx } from '../../components/ui';
import { Ring } from '../../components/charts';
import { Flashcards } from '../../components/study';
import { ClassSummary } from '../../components/classSummary';
import { FileDrop, FileChips, MediaViewer } from '../../components/files';
import { assetUrl, fmtBytes } from '../../lib/assets';

function LessonView({ s }) {
  if (!s) return <div className="video muted">Select a lesson to begin</div>;
  return <MediaViewer url={s.url} kind={s.kind} name={s.name} />;
}

/* ---------------- Quiz engine ---------------- */
function QuizRunner({ courseId, quizMeta, onClose, onDone }) {
  const toast = useToast();
  const { data, error } = useAsync(() => api.get(`/courses/${courseId}/quizzes/${quizMeta._id}`), [quizMeta._id]);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [result, setResult] = useState(null);
  const [left, setLeft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [expl, setExpl] = useState({});
  const started = useRef(Date.now());
  const quiz = data?.quiz;

  useEffect(() => { if (quiz) { setAnswers(Array(quiz.questions.length).fill(null)); setLeft(quiz.timeLimitMin * 60); started.current = Date.now(); } }, [quiz]);
  useEffect(() => {
    if (left == null || result) return undefined;
    if (left <= 0) { submit(); return undefined; }
    const t = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(t);
  }, [left, result]); // eslint-disable-line

  async function submit() {
    if (busy || result) return;
    setBusy(true);
    try { const r = await api.post(`/courses/${courseId}/quizzes/${quizMeta._id}/submit`, { answers, durationSec: Math.round((Date.now() - started.current) / 1000) }); setResult(r); toast.reward(r.reward); onDone(); }
    catch (e) { toast.error(e); } finally { setBusy(false); }
  }

  if (error) return <Modal title={quizMeta.title} onClose={onClose}><ErrorState error={error} /></Modal>;
  if (!quiz) return <Modal title={quizMeta.title} onClose={onClose}><Skeleton h={120} /></Modal>;
  if (data.attemptsUsed >= quiz.maxAttempts && !result) return <Modal title={quiz.title} onClose={onClose}><EmptyState icon={LuTarget} title="Attempt limit reached" text={`You have used all ${quiz.maxAttempts} attempts.`} /></Modal>;

  if (result) {
    const { attempt, review } = result;
    return (
      <Modal title={`${quiz.title} — results`} onClose={onClose} wide>
        <div className="row gap-lg mb wrap"><Ring value={attempt.percentage} size={110} label="Score" /><div><h2 style={{ margin: 0 }}>{attempt.passed ? 'Great job! 🎉' : 'Keep practising 💪'}</h2><p className="muted">You got {attempt.correct} of {attempt.total} right. Pass mark: {quiz.passPercent}%. Attempts remaining: {result.attemptsRemaining}.</p></div></div>
        {quiz.questions.map((q, qi) => { const r = review[qi]; return (
          <div key={q._id} className="mb">
            <b>{qi + 1}. {q.question}</b>
            <div className="mt">{q.options.map((o, oi) => <div key={oi} className={cx('option', oi === r.correctIndex && 'right', oi === r.selected && !r.isCorrect && 'wrong')} style={{ cursor: 'default' }}>{oi === r.correctIndex ? <LuCheck /> : null}{o}</div>)}</div>
            {r.explanation && <p className="muted small" style={{ marginTop: -4 }}>💡 {r.explanation}</p>}
            {!r.isCorrect && (expl[q._id] ? <div className="card" style={{ background: 'var(--grad-soft)', padding: 14 }}><div className="row gap-sm small" style={{ color: 'var(--brand)', fontWeight: 700 }}><LuLightbulb /> AI explanation</div>{expl[q._id] === 'loading' ? <span className="spinner" /> : <Markdown text={expl[q._id]} />}</div>
              : <Button size="sm" variant="soft" icon={LuLightbulb} onClick={async () => { setExpl((x) => ({ ...x, [q._id]: 'loading' })); try { const e = await api.post('/ai/explain', { courseId, quizId: quizMeta._id, questionId: q._id, selectedIndex: r.selected ?? -1 }); setExpl((x) => ({ ...x, [q._id]: e.explanation })); } catch (er) { toast.error(er); setExpl((x) => { const n = { ...x }; delete n[q._id]; return n; }); } }}>Explain my mistake</Button>)}
          </div>); })}
        <div className="row end"><Button onClick={onClose}>Close</Button></div>
      </Modal>
    );
  }

  const q = quiz.questions[i];
  const mm = String(Math.floor(left / 60)).padStart(2, '0'), ss = String(left % 60).padStart(2, '0');
  return (
    <Modal title={quiz.title} onClose={() => (answers.some((a) => a !== null) ? toast.info('Submit or finish the quiz first') : onClose())} wide>
      <div className="row between mb"><Badge tone="brand">Question {i + 1} / {quiz.questions.length}</Badge><Badge tone={left < 60 ? 'bad' : undefined}><LuClock /> {mm}:{ss}</Badge></div>
      <Progress value={((i + 1) / quiz.questions.length) * 100} />
      <h3 className="mt">{q.question}</h3>
      {q.options.map((o, oi) => <button key={oi} className={cx('option', answers[i] === oi && 'sel')} onClick={() => setAnswers((a) => a.map((x, xi) => (xi === i ? oi : x)))}><span className="avatar" style={{ width: 28, height: 28, fontSize: '.75rem', background: answers[i] === oi ? undefined : 'var(--surface-2)', color: answers[i] === oi ? '#fff' : 'var(--ink-2)' }}>{String.fromCharCode(65 + oi)}</span>{o}</button>)}
      <div className="row between mt">
        <Button variant="ghost" disabled={i === 0} onClick={() => setI(i - 1)}>Previous</Button>
        {i < quiz.questions.length - 1 ? <Button onClick={() => setI(i + 1)}>Next</Button> : <Button loading={busy} onClick={submit}>Submit quiz</Button>}
      </div>
      <p className="tiny faint">{answers.filter((a) => a !== null).length} of {quiz.questions.length} answered. Unanswered questions count as incorrect.</p>
    </Modal>
  );
}

/* ---------------- Assignments ---------------- */
function Assignments({ course }) {
  const toast = useToast();
  const subs = useAsync(async () => Object.fromEntries(await Promise.all(course.assignments.map(async (a) => [a._id, (await api.get(`/courses/${course._id}/assignments/${a._id}/submissions`)).submissions[0]]))), [course._id]);
  const [open, setOpen] = useState(null);
  const [f, setF] = useState({ file: null, note: '' });
  if (!course.assignments.length) return <EmptyState icon={LuFileText} title="No assignments yet" text="Your instructor has not posted any assignments." />;
  return (
    <div className="col gap">
      {course.assignments.map((a) => { const s = subs.data?.[a._id]; const late = a.dueDate && new Date(a.dueDate) < new Date(); return (
        <Card key={a._id}>
          <div className="row between wrap gap"><div><b>{a.title}</b><div className="muted small">{a.description}</div>{a.attachments?.length > 0 && <div className="mt"><FileChips files={a.attachments} /></div>}</div>
            <div className="row gap-sm">{a.dueDate && <Badge tone={late ? 'bad' : 'warn'}><LuCalendarClock /> {fmtDateTime(a.dueDate)}</Badge>}<Badge>{a.maxPoints} pts</Badge></div></div>
          <div className="row between mt wrap gap">
            {s ? <span className="small">{s.status === 'graded' ? <Badge tone="ok">Graded {s.points}/{a.maxPoints}</Badge> : <Badge tone="brand">Submitted</Badge>} <a href={assetUrl(s.fileUrl)} target="_blank" rel="noreferrer noopener">{s.fileName || 'your file'}</a> {s.feedback && <span className="muted">“{s.feedback}”</span>}</span> : <Badge>Not submitted</Badge>}
            {!late && s?.status !== 'graded' && <Button size="sm" variant="soft" icon={LuNotebookPen} onClick={() => { setOpen(a); setF({ file: null, note: s?.note || '' }); }}>{s ? 'Resubmit' : 'Submit work'}</Button>}
          </div>
        </Card>); })}
      {open && (
        <Modal title={`Submit: ${open.title}`} onClose={() => setOpen(null)}>
          <form onSubmit={async (e) => { e.preventDefault(); try { await api.post(`/courses/${course._id}/assignments/${open._id}/submit`, { fileUrl: f.file.url, fileName: f.file.name, fileSize: f.file.size, note: f.note }); toast.success('Submitted'); setOpen(null); subs.reload(); } catch (er) { toast.error(er); } }}>
            <Field label="Your work"><FileDrop purpose="submission" value={f.file} onChange={(x) => setF({ ...f, file: x })} hint="PDF, Word, code, images, zip" /></Field>
            <Field label="Note (optional)"><Textarea value={f.note} maxLength={1000} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
            <div className="row end gap"><Button variant="ghost" type="button" onClick={() => setOpen(null)}>Cancel</Button><Button type="submit" disabled={!f.file}>Submit</Button></div>
          </form>
        </Modal>
      )}
    </div>
  );
}

/* ---------------- Community chat (Socket.IO) ---------------- */
function Community({ courseId, user }) {
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [live, setLive] = useState(false);
  const sock = useRef(null);
  const end = useRef();
  useEffect(() => {
    let off = false;
    api.get(`/chat/${courseId}`, { channel: 'community' }).then((d) => !off && setMsgs(d.messages)).catch(() => {});
    connectSocket().then((s) => {
      if (off) { s.disconnect(); return; }
      sock.current = s;
      s.on('connect', () => s.emit('course:join', courseId, (r) => setLive(!!r?.ok)));
      s.on('chat:message', (m) => m.channel === 'community' && setMsgs((x) => [...x, m]));
    }).catch(() => {});
    return () => { off = true; sock.current?.disconnect(); };
  }, [courseId]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs.length]);
  const send = (e) => { e.preventDefault(); if (!text.trim()) return; sock.current?.emit('chat:send', { courseId, text, channel: 'community' }, () => {}); setText(''); };
  return (
    <Card className="chat">
      <div className="row between mb"><b>Course community</b><Badge tone={live ? 'ok' : undefined}>{live ? '● Live' : 'Connecting…'}</Badge></div>
      <div className="chat-log">
        {msgs.length === 0 && <p className="muted small" style={{ margin: 'auto' }}>No messages yet. Say hello 👋</p>}
        {msgs.map((m) => { const mine = String(m.sender) === String(user._id); return (
          <div key={m._id} className={cx('bubble', mine ? 'me' : 'ai')}><div className="tiny" style={{ opacity: .75 }}>{mine ? 'You' : m.senderName}{m.senderRole === 'instructor' && ' · Instructor'} · {timeAgo(m.createdAt)}</div>{m.text}</div>); })}
        <div ref={end} />
      </div>
      <form className="chat-in" onSubmit={send}><input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Message the class…" maxLength={2000} aria-label="Message" /><Button type="submit" icon={LuSend} aria-label="Send" /></form>
    </Card>
  );
}

/* ---------------- AI Tutor ---------------- */
const SUGGESTIONS = ['Summarize the key ideas of this course', 'Explain the current lesson in simple words', 'Give me 3 practice questions'];
function Tutor({ courseId, lessonName }) {
  const toast = useToast();
  const status = useAsync(() => api.get('/ai/status'), []);
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState(null);
  const end = useRef();
  const ctrl = useRef();
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs]);
  useEffect(() => () => ctrl.current?.abort(), []);

  const ask = async (q) => {
    const message = (q ?? text).trim();
    if (!message || busy) return;
    const history = msgs.filter((m) => m.text).map((m) => ({ role: m.role, text: m.text }));
    setMsgs((m) => [...m, { role: 'user', text: message }, { role: 'assistant', text: '', streaming: true, sources: [] }]);
    setText(''); setBusy(true);
    ctrl.current = new AbortController();
    const patch = (fn) => setMsgs((m) => m.map((x, i) => (i === m.length - 1 ? fn(x) : x)));
    try {
      await api.streamTutor({ courseId, message: lessonName && /current lesson/i.test(message) ? `${message} (lesson: ${lessonName})` : message, history }, {
        signal: ctrl.current.signal,
        onSources: (s) => patch((x) => ({ ...x, sources: s })),
        onDelta: (t) => patch((x) => ({ ...x, text: x.text + t })),
        onError: (er) => patch((x) => ({ ...x, text: x.text || `⚠️ ${er}`, streaming: false })),
        onDone: () => patch((x) => ({ ...x, streaming: false })),
      });
    } catch (e) { patch((x) => ({ ...x, text: `⚠️ ${e.message}`, streaming: false })); }
    patch((x) => ({ ...x, streaming: false }));
    setBusy(false);
  };

  const makePlan = async () => {
    const hrs = Number(window.prompt('How many hours per week can you study?', '5'));
    if (!hrs) return;
    try { setPlan((await api.post('/ai/study-plan', { courseId, hoursPerWeek: hrs })).plan); } catch (e) { toast.error(e); }
  };

  return (
    <Card className="chat">
      <div className="row between mb wrap gap"><div className="row gap-sm"><LuBot style={{ color: 'var(--brand)' }} /><b>AI Tutor</b><Badge tone="brand">EduStack AI</Badge></div><Button size="sm" variant="soft" icon={AiMark} onClick={makePlan}>Study plan</Button></div>
      {status.data && !status.data.configured && <div className="card" style={{ background: 'rgba(245,158,11,.1)', marginBottom: 10 }}><span className="small">EduStack AI Tutor is not configured yet. Ask your administrator to enable AI services.</span></div>}
      <div className="chat-log">
        {msgs.length === 0 && (
          <div className="state" style={{ margin: 'auto' }}><div className="orb"><AiMark /></div><h3>Ask me anything about this course</h3><p className="muted small">I answer from your course material and cite the lessons I used.</p>
            <div className="chips" style={{ justifyContent: 'center' }}>{SUGGESTIONS.map((s) => <button key={s} className="chip" onClick={() => ask(s)}>{s}</button>)}</div></div>)}
        {msgs.map((m, i) => (
          <div key={i} className={cx('bubble', m.role === 'user' ? 'me' : 'ai')}>
            {m.role === 'user' ? m.text : <>{m.text ? <Markdown text={m.text} /> : <span className="spinner" />}{m.streaming && m.text && <span className="caret" />}
              {m.sources?.length > 0 && !m.streaming && <div className="row gap-sm wrap mt">{m.sources.map((s) => <Badge key={s.id} tone="brand">{s.id} · {s.label}</Badge>)}</div>}</>}
          </div>))}
        <div ref={end} />
      </div>
      <form className="chat-in" onSubmit={(e) => { e.preventDefault(); ask(); }}>
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask a question…" maxLength={1500} aria-label="Ask the AI tutor" disabled={busy} />
        <Button type="submit" icon={LuSend} loading={busy} aria-label="Send" />
      </form>
      {plan && <Modal title="Your study plan" onClose={() => setPlan(null)}><Markdown text={plan} /></Modal>}
    </Card>
  );
}

/* ---------------- Notes, announcements ---------------- */
function Notes({ courseId, lessonId }) {
  const toast = useToast();
  const confirm = useConfirm();
  const { data, reload } = useAsync(() => api.get('/notes', { courseId, lessonId }), [courseId, lessonId]);
  const [text, setText] = useState('');
  const add = async (e) => { e.preventDefault(); if (!text.trim()) return; try { await api.post('/notes', { courseId, lessonId, text }); setText(''); reload(); } catch (er) { toast.error(er); } };
  const [improved, setImproved] = useState(null);
  const [imBusy, setImBusy] = useState(false);
  const improve = async () => {
    const all = (data?.notes || []).map((n) => n.text).reverse().join('\n');
    if (all.length < 10) return toast.info('Write a few notes first');
    setImBusy(true);
    try { setImproved((await api.post('/ai/notes/enhance', { text: all.slice(0, 4000) })).notes); } catch (e) { toast.error(e); } finally { setImBusy(false); }
  };
  return (
    <Card>
      <div className="row gap-sm mb"><LuStickyNote style={{ color: 'var(--brand)' }} /><b>My notes</b><Badge>{data?.notes.length || 0}</Badge><span className="grow" />{data?.notes.length > 0 && <Button size="sm" variant="soft" icon={AiMark} loading={imBusy} onClick={improve}>Improve with AI</Button>}</div>
      {improved && <Modal title="AI-improved notes" onClose={() => setImproved(null)}><Markdown text={improved} /><div className="row end mt"><Button variant="ghost" onClick={() => navigator.clipboard?.writeText(improved).then(() => toast.success('Copied'))}>Copy</Button></div></Modal>}
      <form className="row gap" onSubmit={add}><input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a note for this lesson…" maxLength={2000} aria-label="New note" /><Button type="submit" icon={LuPlus} aria-label="Add note" disabled={!text.trim()} /></form>
      {data?.notes.map((n) => <div key={n._id} className="timeline-item" style={{ alignItems: 'start' }}><span className="grow small" style={{ whiteSpace: 'pre-wrap' }}>{n.text}<div className="faint tiny">{timeAgo(n.createdAt)}</div></span><button className="icon-btn" aria-label="Delete note" onClick={async () => { if (await confirm({ title: 'Delete note?', message: 'This cannot be undone.', danger: true, confirmText: 'Delete' })) api.del(`/notes/${n._id}`).then(reload).catch(toast.error); }}><LuTrash2 /></button></div>)}
    </Card>
  );
}

function Updates({ courseId }) {
  const { data, error, reload } = useAsync(() => api.get(`/courses/${courseId}/announcements`), [courseId]);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <Skeleton h={120} r={16} />;
  if (!data.announcements.length) return <EmptyState icon={LuMegaphone} title="No announcements yet" text="Your instructor's updates will appear here." />;
  return <div className="col gap">{data.announcements.map((a) => <Card key={a._id}><div className="row between wrap gap"><b>{a.title}</b><span className="faint small">{timeAgo(a.createdAt)} · {a.author?.firstName} {a.author?.lastName}</span></div><p className="muted" style={{ whiteSpace: 'pre-wrap', margin: '8px 0 0' }}>{a.body}</p></Card>)}</div>;
}

/* ---------------- Player page ---------------- */
export default function Player({ id }) {
  const { user } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const lessonParam = useSearchParams().get('lesson');
  const { data, error, loading, reload } = useAsync(() => api.get(`/courses/${id}`), [id]);
  const [tab, setTab] = useState('lesson');
  const [active, setActive] = useState(null);
  const [quiz, setQuiz] = useState(null);
  const [busy, setBusy] = useState(false);
  const [study, setStudy] = useState(null);
  const [aiBusy, setAiBusy] = useState(null);
  const [lang, setLang] = useState('');
  const [classSum, setClassSum] = useState(null);

  const course = data?.course;
  useEffect(() => {
    if (!course?.sessions?.length) return;
    if (lessonParam && course.sessions.some((s) => String(s._id) === lessonParam)) {
      setActive(lessonParam);
      setTab('lesson');
    } else if (!active || !course.sessions.some((s) => String(s._id) === String(active))) {
      setActive(course.sessions[0]._id);
    }
  }, [course, lessonParam]); // eslint-disable-line
  const done = useMemo(() => new Set((data?.enrollment?.completedSessions || []).map(String)), [data]);

  if (loading && !data) return <Skeleton h={420} r={20} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data.access.enrolled && !data.access.manages) return <Redirect to={`/courses/${id}`} />;
  const isLearner = user.role === 'student';
  const progress = data.enrollment?.progressPct || 0;
  const lesson = course.sessions.find((s) => s._id === active);

  const complete = async () => {
    try { const r = await api.put(`/courses/${id}/sessions/${active}/complete`); toast.success('Lesson marked complete'); toast.reward(r.reward); reload(); } catch (e) { toast.error(e); }
  };
  const runAi = async (type) => {
    setAiBusy(type);
    try {
      if (type === 'cards') setStudy({ type, cards: (await api.post(`/ai/courses/${id}/flashcards`, { lessonId: active, count: 8 })).cards });
      else setStudy({ type, summary: (await api.post(`/ai/courses/${id}/summary`, { lessonId: active, language: lang || undefined })).summary });
    } catch (e) { toast.error(e); } finally { setAiBusy(null); }
  };
  const certificate = async () => {
    setBusy(true);
    try { await api.download(`/courses/${id}/certificate`, `EduStack-certificate.pdf`, { method: 'POST' }); toast.success('Certificate downloaded'); } catch (e) { toast.error(e); } finally { setBusy(false); }
  };
  const tabs = [
    { id: 'lesson', label: 'Lesson', icon: LuPlay },
    { id: 'quizzes', label: 'Quizzes', icon: LuTarget, count: course.quizzes.length },
    { id: 'assignments', label: 'Assignments', icon: LuFileText, count: course.assignments.length },
    { id: 'live', label: 'Live classes', icon: LuVideo, count: course.liveSessions.length },
    { id: 'updates', label: 'Updates', icon: LuMegaphone },
    { id: 'community', label: 'Community', icon: LuMessagesSquare },
    ...(isLearner ? [{ id: 'tutor', label: 'AI Tutor', icon: AiMark }] : []),
  ];

  return (
    <>
      <div className="row between wrap gap mb">
        <div className="row gap"><Ring value={progress} size={72} /><div><h1 style={{ fontSize: '1.5rem', margin: 0 }}>{course.name}</h1><span className="muted small">{course.instructor?.firstName} {course.instructor?.lastName}{data.enrollment && <> · Grade <b>{data.enrollment.grade}</b></>}</span></div></div>
        <div className="row gap">
          {data.access.manages && <Link to={`/instructor/courses/${id}`} className="btn btn-ghost">Manage</Link>}
          {isLearner && <Button variant={progress === 100 ? 'primary' : 'ghost'} icon={LuAward} disabled={progress < 100} loading={busy} onClick={certificate} title={progress < 100 ? 'Complete the course to unlock' : ''}>Certificate</Button>}
        </div>
      </div>
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      <div className={tab === 'lesson' ? 'player' : undefined}>
        <div className="col gap" style={{ minWidth: 0 }}>
          {tab === 'lesson' && (<>
            <LessonView s={lesson} />
            {lesson && <div className="row between wrap gap"><div><h3 style={{ margin: 0 }}>{lesson.name}</h3><span className="muted small row gap-sm wrap">{lesson.category}{lesson.kind === 'live-recording' && <Badge tone="bad">● recorded live class</Badge>}{lesson.transcriptStatus === 'ready' && <Badge tone="ok" title="The AI tutor can answer questions from this lesson"><AiMark /> transcript</Badge>}{lesson.sizeBytes ? <span>{fmtBytes(lesson.sizeBytes)}</span> : null}</span></div>
              {isLearner && (done.has(String(lesson._id)) ? <Badge tone="ok"><LuCheck /> Completed</Badge> : <Button icon={LuCheck} onClick={complete}>Mark as complete</Button>)}</div>}
            {lesson && isLearner && (<>
              <div className="row gap wrap"><select className="select" value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Summary language" style={{ width: 150 }}><option value="">Summary: English</option><option>Hindi</option><option>Gujarati</option><option>Marathi</option><option>Tamil</option></select><Button variant="soft" icon={AiMark} loading={aiBusy === 'summary'} onClick={() => runAi('summary')}>AI summary</Button><Button variant="soft" icon={LuLayers} loading={aiBusy === 'cards'} onClick={() => runAi('cards')}>AI flashcards</Button></div>
              <Notes courseId={id} lessonId={lesson._id} />
            </>)}
            {course.sessions.length === 0 && <EmptyState icon={LuPlay} title="No lessons yet" text="Lessons will appear here once the instructor adds them." />}
          </>)}
          {tab === 'quizzes' && (course.quizzes.length === 0 ? <EmptyState icon={LuTarget} title="No quizzes yet" /> : (
            <div className="grid g2">{course.quizzes.map((q) => <Card key={q._id} hover><div className="row between"><b>{q.title}</b><Badge>{q.questionCount} Qs</Badge></div><div className="muted small mt">{q.timeLimitMin} min · pass at {q.passPercent}% · {q.maxAttempts} attempts</div><div className="mt"><Button block icon={LuRotateCcw} disabled={!isLearner} onClick={() => setQuiz(q)}>{isLearner ? 'Start quiz' : 'Learners only'}</Button></div></Card>)}</div>))}
          {tab === 'assignments' && <Assignments course={course} />}
          {tab === 'live' && (course.liveSessions.length === 0 ? <EmptyState icon={LuVideo} title="No live classes scheduled" /> : (
            <div className="col gap">{course.liveSessions.map((l) => <Card key={l._id}><div className="row between wrap gap"><div><b>{l.title}</b><div className="muted small"><LuCalendarClock style={{ verticalAlign: -2 }} /> {fmtDateTime(l.scheduledAt)}</div></div>
              {l.status === 'live' ? <Button icon={LuVideo} onClick={() => nav(`/live/${id}/${l._id}`)}>Join now</Button> : <Badge tone={l.status === 'ended' ? undefined : 'brand'}>{l.status}</Badge>}</div>
                {l.status === 'ended' && <div className="row gap-sm wrap mt">{l.recording?.status === 'ready' && l.recording.lessonId ? <Button size="sm" icon={LuPlay} onClick={() => { setActive(l.recording.lessonId); setTab('lesson'); }}>Watch recording</Button> : l.recording?.status === 'processing' ? <Badge tone="warn"><span className="spinner" style={{ width: 11, height: 11 }} /> recording is being processed</Badge> : <Badge>no recording</Badge>}<Button size="sm" variant="soft" icon={AiMark} onClick={() => setClassSum(l)}>AI class summary</Button></div>}</Card>)}</div>))}
          {tab === 'updates' && <Updates courseId={id} />}
          {tab === 'community' && <Community courseId={id} user={user} />}
          {tab === 'tutor' && <Tutor courseId={id} lessonName={lesson?.name} />}
        </div>
        {tab === 'lesson' && (
          <Card style={{ padding: 12 }}>
            <div className="row between" style={{ padding: '4px 8px 10px' }}><b>Lessons</b><span className="muted small">{done.size}/{course.sessions.length}</span></div>
            {course.sessions.map((s, i) => <button key={s._id} className={cx('lesson', active === s._id && 'active')} onClick={() => setActive(s._id)}><span className={cx('tick', done.has(String(s._id)) && 'done')}>{done.has(String(s._id)) && <LuCheck />}</span><span className="grow trunc">{i + 1}. {s.name}</span>{s.durationMin ? <span className="faint tiny">{s.durationMin}m</span> : null}</button>)}
          </Card>
        )}
      </div>
      {study?.type === 'cards' && <Flashcards cards={study.cards} title={`Flashcards · ${lesson?.name || ''}`} onClose={() => setStudy(null)} />}
      {study?.type === 'summary' && <Modal title={`Summary · ${lesson?.name || ''}`} onClose={() => setStudy(null)}><Markdown text={study.summary} /></Modal>}
      {classSum && <ClassSummary course={course} live={classSum} onClose={() => setClassSum(null)} />}
      {quiz && <QuizRunner courseId={id} quizMeta={quiz} onClose={() => { setQuiz(null); reload(); }} onDone={reload} />}
    </>
  );
}
