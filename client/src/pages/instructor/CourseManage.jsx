import { useEffect, useState } from 'react';
import {
  LuCheck, LuUpload, LuChartColumn, LuMegaphone, LuSettings2, LuListVideo, LuTarget, LuFileText, LuVideo, LuUsers, LuPlus, LuTrash2, LuDownload, LuRocket, LuArchive, LuPlay, LuSquare, LuMail, LuEye,
} from 'react-icons/lu';
import { api } from '../../lib/api';
import { useConfirm, useToast } from '../../lib/contexts';
import { useAsync, fmtDateTime, timeAgo } from '../../lib/hooks';
import { Link, useNavigate } from '../../lib/router';
import { BarList } from '../../components/charts';
import { FileDrop, FileChips, MediaViewer, kindOfMime } from '../../components/files';
import { ClassSummary } from '../../components/classSummary';
import { assetUrl, fmtBytes, fmtDuration } from '../../lib/assets';
import {
  AiMark, Avatar, Badge, Button, Card, DataTable, DateTimeInput, EmptyState, ErrorState, Field, Input, Markdown, Modal, PageHeader, Pagination, Progress, Select, Skeleton, Tabs, Textarea,
} from '../../components/ui';

/* ---------- Overview / settings ---------- */
function CourseDesigner({ course, onApply }) {
  const toast = useToast();
  const aiOn = useAsync(() => api.get('/ai/status'), []).data?.configured;
  const [f, setF] = useState({ audience: '', level: course.level || 'beginner', lessons: 8 });
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState(null);
  const make = async (e) => { e.preventDefault(); setBusy(true); try { setDraft((await api.post(`/ai/courses/${course._id}/outline`, { ...f, lessons: Number(f.lessons) })).draft); } catch (er) { toast.error(er); } finally { setBusy(false); } };
  return (
    <Card>
      <div className="card-title"><h3 className="row gap-sm"><AiMark style={{ color: 'var(--brand)' }} /> AI course designer</h3><Badge tone="brand">new</Badge></div>
      <p className="muted small" style={{ marginTop: 0 }}>Generate a highlight, description, syllabus and a lesson plan. You review before anything is applied.</p>
      <form onSubmit={make}>
        <Field label="Who is it for?"><Input value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })} placeholder="e.g. Final-year students new to databases" /></Field>
        <div className="grid g2" style={{ gap: 12 }}><Field label="Level"><Select value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></Select></Field><Field label="Lessons"><Input type="number" min="3" max="20" value={f.lessons} onChange={(e) => setF({ ...f, lessons: e.target.value })} /></Field></div>
        <Button type="submit" icon={AiMark} loading={busy} disabled={!aiOn}>{aiOn ? 'Design with AI' : 'AI not configured'}</Button>
      </form>
      {draft && (
        <Modal title="AI course draft" onClose={() => setDraft(null)} wide>
          <p><b>{draft.highlight}</b></p><p className="muted" style={{ whiteSpace: 'pre-wrap' }}>{draft.description}</p>
          <h4>Syllabus</h4><p className="muted small" style={{ whiteSpace: 'pre-wrap' }}>{draft.syllabus}</p>
          <h4>Lesson plan</h4><ol className="muted small">{draft.lessons.map((l) => <li key={l.title}><b>{l.title}</b>: {l.summary}</li>)}</ol>
          <div className="row end gap"><Button variant="ghost" onClick={() => setDraft(null)}>Discard</Button><Button icon={LuCheck} onClick={() => { onApply(draft); setDraft(null); }}>Apply to course</Button></div>
        </Modal>)}
    </Card>
  );
}

function Overview({ course, reload }) {
  const toast = useToast(); const confirm = useConfirm(); const nav = useNavigate();
  const [f, setF] = useState({ name: course.name, description: course.description || '', syllabus: course.syllabus || '', highlight: course.highlight || '', category: course.category || '', level: course.level, isFree: course.isFree, price: course.price, thumbnailUrl: course.thumbnailUrl || '' });
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await api.put(`/courses/${course._id}`, { ...f, price: f.isFree ? 0 : Number(f.price), thumbnailUrl: f.thumbnailUrl || '' }); toast.success('Course saved'); reload(); } catch (er) { toast.error(er); } finally { setBusy(false); }
  };
  const status = async (s) => { try { await api.patch(`/courses/${course._id}/status`, { status: s }); toast.success(`Course ${s}`); reload(); } catch (er) { toast.error(er); } };
  const del = async () => {
    if (!(await confirm({ title: 'Delete this course?', message: 'All enrollments, quiz attempts and submissions will be permanently removed.', confirmText: 'Delete course', danger: true }))) return;
    try { await api.del(`/courses/${course._id}`); toast.success('Course deleted'); nav('/instructor/courses'); } catch (er) { toast.error(er); }
  };
  return (
    <div className="grid" style={{ gridTemplateColumns: '2fr 1fr' }}>
      <Card><form onSubmit={save}>
        <Field label="Title"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></Field>
        <Field label="One-line highlight"><Input value={f.highlight} onChange={(e) => setF({ ...f, highlight: e.target.value })} maxLength={300} /></Field>
        <Field label="Description"><Textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <Field label="Syllabus (also used by the AI tutor)"><Textarea value={f.syllabus} onChange={(e) => setF({ ...f, syllabus: e.target.value })} style={{ minHeight: 140 }} /></Field>
        <div className="grid g2" style={{ gap: 12 }}><Field label="Category"><Input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} /></Field><Field label="Level"><Select value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></Select></Field></div>
        <Field label="Course thumbnail"><FileDrop purpose="thumbnail" hint="16:9 works best" value={f.thumbnailUrl ? { url: f.thumbnailUrl, kind: 'image', name: 'Thumbnail' } : null} onChange={(x) => setF({ ...f, thumbnailUrl: x ? x.url : '' })} /></Field>
        <div className="row gap wrap mb"><label className="row gap-sm"><input type="checkbox" checked={f.isFree} onChange={(e) => setF({ ...f, isFree: e.target.checked })} /> Free</label>{!f.isFree && <Input type="number" min="1" style={{ width: 160 }} value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />}</div>
        <Button type="submit" loading={busy}>Save changes</Button>
      </form></Card>
      <div className="col gap">
        <Card><h3>Status</h3><Badge tone={course.status === 'published' ? 'ok' : 'warn'}>{course.status}</Badge>
          <div className="col gap mt">
            {course.status !== 'published' && <Button icon={LuRocket} onClick={() => status('published')}>Publish course</Button>}
            {course.status === 'published' && <Button variant="ghost" icon={LuArchive} onClick={() => status('archived')}>Archive</Button>}
            {course.status === 'archived' && <Button variant="ghost" onClick={() => status('draft')}>Move to draft</Button>}
            <Link to={`/courses/${course._id}`} className="btn btn-ghost"><LuEye /> Preview public page</Link>
          </div></Card>
        <CourseDesigner course={course} onApply={(d) => { setF((x) => ({ ...x, highlight: d.highlight.slice(0, 300), description: d.description, syllabus: d.syllabus })); toast.success('Draft applied to the form. Review and press Save changes.'); }} />
        <Card style={{ borderColor: 'rgba(239,68,68,.4)' }}><h3>Danger zone</h3><p className="muted small">Deleting removes all learner data for this course.</p><Button variant="danger" icon={LuTrash2} onClick={del}>Delete course</Button></Card>
      </div>
    </div>
  );
}

/* ---------- Lessons ---------- */
function Lessons({ course, reload }) {
  const toast = useToast(); const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState(null);
  const [file, setFile] = useState(null);
  const [f, setF] = useState({ name: '', category: 'General', durationMin: '', transcript: '' });
  const [busy, setBusy] = useState(false);
  const aiOn = useAsync(() => api.get('/ai/status'), []).data?.configured;
  const reset = () => { setFile(null); setF({ name: '', category: 'General', durationMin: '', transcript: '' }); };
  const add = async (e) => {
    e.preventDefault(); if (!file) return toast.info('Upload a file first'); setBusy(true);
    try { await api.post(`/courses/${course._id}/sessions`, { name: f.name || file.name.replace(/\.[^.]+$/, ''), url: file.url, kind: file.kind === 'text' ? 'file' : file.kind, fileName: file.name, sizeBytes: file.size, category: f.category, durationMin: f.durationMin ? Number(f.durationMin) : undefined, transcript: f.transcript || undefined }); toast.success('Lesson added'); setOpen(false); reset(); reload(); }
    catch (er) { toast.error(er); } finally { setBusy(false); }
  };
  const transcribe = async (s) => { try { await api.post(`/ai/courses/${course._id}/sessions/${s._id}/transcribe`); toast.success('AI transcription started. This can take a few minutes.'); reload(); } catch (e) { toast.error(e); } };
  const hasWork = course.sessions.some((s) => s.transcriptStatus === 'processing');
  useEffect(() => { if (!hasWork) return undefined; const t = setInterval(reload, 8000); return () => clearInterval(t); }, [hasWork, reload]);
  const canAi = (s) => ['video', 'audio', 'live-recording'].includes(s.kind) && Boolean(s.url) && (s.url.startsWith('/uploads/') || s.url.includes('.blob.vercel-storage.com/'));
  const isMedia = (s) => ['video', 'audio', 'live-recording'].includes(s.kind);
  return (
    <>
      <div className="row between mb"><span className="muted">{course.sessions.length} lessons</span><Button icon={LuPlus} onClick={() => setOpen(true)}>Add lesson</Button></div>
      {course.sessions.length === 0 ? <EmptyState icon={LuListVideo} title="No lessons yet" text="Upload a video, audio, PDF or slides. Drag and drop works too." action={<Button icon={LuUpload} onClick={() => setOpen(true)}>Upload first lesson</Button>} /> : (
        <Card style={{ padding: 8 }}>{course.sessions.map((s, i) => (
          <div key={s._id} className="timeline-item" style={{ padding: '12px 10px', alignItems: 'center' }}><span className="faint">{String(i + 1).padStart(2, '0')}</span>
            <button type="button" className="grow" onClick={() => setPreview(s)} style={{ background: 'none', border: 0, textAlign: 'left', color: 'inherit', padding: 0, cursor: 'pointer', font: 'inherit' }}>
              <b>{s.name}</b><div className="muted tiny">{[s.kind === 'live-recording' ? 'Live recording' : s.kind, s.sizeBytes ? fmtBytes(s.sizeBytes) : null, s.durationSec ? fmtDuration(s.durationSec) : null].filter(Boolean).join(' · ')}</div>
            </button>
            {s.kind === 'live-recording' && <Badge tone="bad">● recorded live</Badge>}
            {s.transcriptStatus === 'ready' && <Badge tone="ok">{s.transcriptSource === 'ai' ? 'AI transcript' : 'transcript'}</Badge>}
            {s.transcriptStatus === 'processing' && <Badge tone="warn"><span className="spinner" style={{ width: 11, height: 11 }} /> transcribing</Badge>}
            {canAi(s) && s.transcriptStatus !== 'processing' && s.transcriptStatus !== 'ready' && <Button size="sm" variant="soft" icon={AiMark} disabled={!aiOn} title={aiOn ? '' : 'Enable EduStack AI on the server'} onClick={() => transcribe(s)}>{s.transcriptStatus === 'failed' ? 'Retry AI transcript' : 'AI transcript'}</Button>}
            <Button size="sm" variant="ghost" icon={isMedia(s) ? LuPlay : LuEye} onClick={() => setPreview(s)}>{isMedia(s) ? 'Play' : 'View'}</Button>
            <Badge>{s.category}</Badge>
            <button className="icon-btn" aria-label="Delete lesson" onClick={async () => { if (await confirm({ title: 'Delete lesson?', message: `${s.name}. The uploaded file is deleted too.`, danger: true, confirmText: 'Delete' })) { await api.del(`/courses/${course._id}/sessions/${s._id}`).then(reload).catch(toast.error); } }}><LuTrash2 /></button></div>))}</Card>)}
      {preview && (
        <Modal title={preview.name} onClose={() => setPreview(null)} wide>
          <MediaViewer url={preview.url} kind={preview.kind} name={preview.name} poster={course.thumbnailUrl} />
          <div className="row between wrap gap mt">
            <span className="muted small row gap-sm wrap">{preview.category}{preview.kind === 'live-recording' && <Badge tone="bad">● recorded live</Badge>}{preview.sizeBytes ? <span>{fmtBytes(preview.sizeBytes)}</span> : null}</span>
            <Link className="btn btn-soft btn-sm" to={`/learn/${course._id}?lesson=${preview._id}`}><LuPlay /> Open in course player</Link>
          </div>
          {preview.transcript && <Card className="mt" style={{ maxHeight: 180, overflowY: 'auto' }}><b className="tiny muted">Transcript</b><p className="small" style={{ whiteSpace: 'pre-wrap', margin: '6px 0 0' }}>{preview.transcript}</p></Card>}
        </Modal>)}
      {open && (
        <Modal title="Add a lesson" onClose={() => setOpen(false)} wide>
          <form onSubmit={add}>
            <FileDrop purpose="lesson" value={file} onChange={(x) => { setFile(x); if (x && !f.name) setF((y) => ({ ...y, name: x.name.replace(/\.[^.]+$/, '') })); }} hint="video, audio, PDF, slides" />
            <div className="grid g2 mt" style={{ gap: 12 }}><Field label="Title"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></Field><Field label="Section"><Input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} /></Field></div>
            <Field label="Duration (minutes, optional)"><Input type="number" min="0" value={f.durationMin} onChange={(e) => setF({ ...f, durationMin: e.target.value })} style={{ width: 160 }} /></Field>
            <Field label="Transcript / notes (optional). Powers the AI tutor, flashcards and quiz generator"><Textarea value={f.transcript} onChange={(e) => setF({ ...f, transcript: e.target.value })} placeholder="Paste a transcript, or leave empty and use “AI transcript” after adding a video." style={{ minHeight: 120 }} /></Field>
            <div className="row end gap"><Button variant="ghost" type="button" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={busy} disabled={!file}>Add lesson</Button></div>
          </form>
        </Modal>)}
    </>
  );
}

/* ---------- Quizzes (manual + AI draft) ---------- */
const blankQ = () => ({ question: '', options: ['', '', '', ''], correctIndex: 0, explanation: '' });
function QuizEditor({ course, initial, onClose, reload }) {
  const toast = useToast();
  const [q, setQ] = useState(initial || { title: '', timeLimitMin: 20, passPercent: 50, maxAttempts: 3, questions: [blankQ()] });
  const [busy, setBusy] = useState(false);
  const setQuestion = (i, patch) => setQ((x) => ({ ...x, questions: x.questions.map((y, yi) => (yi === i ? { ...y, ...patch } : y)) }));
  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await api.post(`/courses/${course._id}/quizzes`, { ...q, timeLimitMin: Number(q.timeLimitMin), passPercent: Number(q.passPercent), maxAttempts: Number(q.maxAttempts) }); toast.success('Quiz saved'); reload(); onClose(); }
    catch (er) { toast.error(er); } finally { setBusy(false); }
  };
  return (
    <Modal title={initial ? 'Review AI-generated quiz' : 'Create quiz'} onClose={onClose} wide>
      <form onSubmit={save}>
        <div className="grid quiz-meta-grid" style={{ gap: 12 }}>
          <div className="quiz-span"><Field label="Title"><Input value={q.title} onChange={(e) => setQ({ ...q, title: e.target.value })} required /></Field></div>
          <Field label="Time (min)"><Input type="number" min="1" value={q.timeLimitMin} onChange={(e) => setQ({ ...q, timeLimitMin: e.target.value })} /></Field>
          <Field label="Pass %"><Input type="number" min="0" max="100" value={q.passPercent} onChange={(e) => setQ({ ...q, passPercent: e.target.value })} /></Field>
        </div>
        {q.questions.map((x, i) => (
          <Card key={i} className="mb" style={{ background: 'var(--surface-2)' }}>
            <div className="row between mb"><b>Question {i + 1}</b>{q.questions.length > 1 && <button type="button" className="icon-btn" aria-label="Remove question" onClick={() => setQ({ ...q, questions: q.questions.filter((_, yi) => yi !== i) })}><LuTrash2 /></button>}</div>
            <Field><Input value={x.question} onChange={(e) => setQuestion(i, { question: e.target.value })} placeholder="Question text" required /></Field>
            {x.options.map((o, oi) => <div key={oi} className="row gap-sm mb"><input type="radio" name={`c${i}`} checked={x.correctIndex === oi} onChange={() => setQuestion(i, { correctIndex: oi })} aria-label={`Mark option ${oi + 1} correct`} /><Input value={o} onChange={(e) => setQuestion(i, { options: x.options.map((z, zi) => (zi === oi ? e.target.value : z)) })} placeholder={`Option ${oi + 1}`} required /></div>)}
            <Input value={x.explanation} onChange={(e) => setQuestion(i, { explanation: e.target.value })} placeholder="Explanation shown after submission (optional)" />
          </Card>))}
        <div className="row between"><Button type="button" variant="ghost" icon={LuPlus} onClick={() => setQ({ ...q, questions: [...q.questions, blankQ()] })}>Add question</Button><div className="row gap"><Button variant="ghost" type="button" onClick={onClose}>Cancel</Button><Button type="submit" loading={busy}>Save quiz</Button></div></div>
      </form>
    </Modal>
  );
}

function Quizzes({ course, reload }) {
  const toast = useToast(); const confirm = useConfirm();
  const [edit, setEdit] = useState(null); // 'new' | draft object
  const [ai, setAi] = useState(false);
  const [g, setG] = useState({ topic: '', count: 5, difficulty: 'medium' });
  const [busy, setBusy] = useState(false);
  const generate = async (e) => {
    e.preventDefault(); setBusy(true);
    try { const r = await api.post(`/ai/courses/${course._id}/generate-quiz`, { ...g, count: Number(g.count) }); setAi(false); setEdit(r.draft); toast.success('Draft ready. Review it before saving.'); }
    catch (er) { toast.error(er); } finally { setBusy(false); }
  };
  return (
    <>
      <div className="row between mb wrap gap"><span className="muted">{course.quizzes.length} quizzes</span><div className="row gap"><Button variant="soft" icon={AiMark} onClick={() => setAi(true)}>Generate with AI</Button><Button icon={LuPlus} onClick={() => setEdit('new')}>New quiz</Button></div></div>
      {course.quizzes.length === 0 ? <EmptyState icon={LuTarget} title="No quizzes yet" text="Create one manually or let EduStack AI draft questions from your lesson transcripts." /> : (
        <div className="grid g2">{course.quizzes.map((q) => <Card key={q._id}><div className="row between"><b>{q.title}</b><Badge>{q.questionCount} Qs</Badge></div><div className="muted small mt">{q.timeLimitMin} min · pass {q.passPercent}% · {q.maxAttempts} attempts</div>
          <div className="row gap mt"><Link className="btn btn-ghost btn-sm" to="#" onClick={(e) => { e.preventDefault(); api.get(`/courses/${course._id}/quizzes/${q._id}/attempts`).then((r) => toast.info(`${r.stats.count} attempts · avg ${r.stats.averagePercent}% · pass rate ${r.stats.passRate}%`)).catch(toast.error); }}>Stats</Link>
            <Button size="sm" variant="ghost" icon={LuTrash2} onClick={async () => { if (await confirm({ title: 'Delete quiz?', message: 'Attempts for this quiz are deleted too.', danger: true, confirmText: 'Delete' })) api.del(`/courses/${course._id}/quizzes/${q._id}`).then(reload).catch(toast.error); }}>Delete</Button></div></Card>)}</div>)}
      {edit && <QuizEditor course={course} initial={edit === 'new' ? null : edit} onClose={() => setEdit(null)} reload={reload} />}
      {ai && (
        <Modal title="Generate quiz with AI" onClose={() => setAi(false)}>
          <p className="muted small">Questions are generated only from your syllabus, lesson names and transcripts. You review everything before it is saved.</p>
          <form onSubmit={generate}>
            <Field label="Topic (optional)"><Input value={g.topic} onChange={(e) => setG({ ...g, topic: e.target.value })} placeholder="Leave blank to cover the whole course" /></Field>
            <div className="grid g2" style={{ gap: 12 }}><Field label="Questions"><Input type="number" min="2" max="15" value={g.count} onChange={(e) => setG({ ...g, count: e.target.value })} /></Field><Field label="Difficulty"><Select value={g.difficulty} onChange={(e) => setG({ ...g, difficulty: e.target.value })}><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></Select></Field></div>
            <div className="row end gap"><Button variant="ghost" type="button" onClick={() => setAi(false)}>Cancel</Button><Button type="submit" icon={AiMark} loading={busy}>Generate</Button></div>
          </form>
        </Modal>)}
    </>
  );
}

/* ---------- Assignments (uploads in, uploads out) ---------- */
function GradeModal({ course, assignment, sub, onClose, onSaved }) {
  const toast = useToast();
  const aiOn = useAsync(() => api.get('/ai/status'), []).data?.configured;
  const [points, setPoints] = useState(sub.points ?? '');
  const [feedback, setFeedback] = useState(sub.feedback || '');
  const [sug, setSug] = useState(null);
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const suggest = async () => {
    setAiBusy(true);
    try { const r = await api.post(`/ai/courses/${course._id}/submissions/${sub._id}/feedback`); setSug(r.suggestion); setPoints(r.suggestion.points); setFeedback(r.suggestion.feedback); }
    catch (e) { toast.error(e); } finally { setAiBusy(false); }
  };
  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await api.patch(`/courses/${course._id}/submissions/${sub._id}/grade`, { points: Number(points), feedback }); toast.success('Graded'); onSaved(); onClose(); } catch (er) { toast.error(er); } finally { setBusy(false); }
  };
  return (
    <Modal title={`Grade: ${sub.student.firstName} ${sub.student.lastName}`} onClose={onClose}>
      <div className="card" style={{ background: 'var(--surface-2)', marginBottom: 14 }}>
        <div className="row between wrap gap"><a className="btn btn-ghost btn-sm" href={assetUrl(sub.fileUrl)} target="_blank" rel="noreferrer noopener"><LuEye /> Open submitted file</a><span className="muted tiny">{sub.fileName} {sub.fileSize ? `· ${fmtBytes(sub.fileSize)}` : ''}</span></div>
        {sub.note && <p className="small muted" style={{ margin: '10px 0 0' }}>Student note: {sub.note}</p>}
      </div>
      <Button variant="soft" icon={AiMark} loading={aiBusy} disabled={!aiOn} onClick={suggest}>{aiOn ? 'Suggest grade & feedback with AI' : 'AI not configured'}</Button>
      {sug && <div className="card mt" style={{ background: 'var(--grad-soft)' }}>
        <div className="tiny muted mb">{sug.analysed === 'file' ? 'AI read the submitted file.' : 'AI could only read the student note (PDF/Office/media files are not readable). Review carefully.'} This is a suggestion: you decide.</div>
        <div className="row gap-sm wrap">{sug.strengths.map((x) => <Badge key={x} tone="ok">+ {x}</Badge>)}{sug.improvements.map((x) => <Badge key={x} tone="warn">↗ {x}</Badge>)}</div></div>}
      <form onSubmit={save} className="mt">
        <div className="grid g2" style={{ gap: 12 }}><Field label={`Points (max ${assignment.maxPoints})`}><Input type="number" min="0" max={assignment.maxPoints} step="0.5" value={points} onChange={(e) => setPoints(e.target.value)} required /></Field></div>
        <Field label="Feedback to the student"><Textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} maxLength={2000} style={{ minHeight: 120 }} /></Field>
        <div className="row end gap"><Button variant="ghost" type="button" onClick={onClose}>Cancel</Button><Button type="submit" loading={busy}>Save grade</Button></div>
      </form>
    </Modal>
  );
}

function Assignments({ course, reload }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: '', description: '', dueDate: '', maxPoints: 100 });
  const [files, setFiles] = useState([]);
  const [view, setView] = useState(null);
  const [grading, setGrading] = useState(null);
  const subs = useAsync(() => (view ? api.get(`/courses/${course._id}/assignments/${view._id}/submissions`) : Promise.resolve({ submissions: [] })), [view?._id]);
  return (
    <>
      <div className="row between mb"><span className="muted">{course.assignments.length} assignments</span><Button icon={LuPlus} onClick={() => setOpen(true)}>New assignment</Button></div>
      {course.assignments.length === 0 ? <EmptyState icon={LuFileText} title="No assignments yet" text="Post a brief, attach reference files and set a deadline." /> : <div className="col gap">{course.assignments.map((a) => <Card key={a._id}><div className="row between wrap gap"><div><b>{a.title}</b><div className="muted small">{a.description}</div>{a.attachments?.length > 0 && <div className="mt"><FileChips files={a.attachments} /></div>}</div><div className="row gap"><Badge>{a.maxPoints} pts</Badge>{a.dueDate && <Badge tone="warn">{fmtDateTime(a.dueDate)}</Badge>}<Button size="sm" variant="soft" onClick={() => setView(a)}>Submissions</Button><button className="icon-btn" aria-label="Delete" onClick={() => api.del(`/courses/${course._id}/assignments/${a._id}`).then(reload).catch(toast.error)}><LuTrash2 /></button></div></div></Card>)}</div>}
      {open && <Modal title="New assignment" onClose={() => setOpen(false)}><form onSubmit={async (e) => { e.preventDefault(); try { await api.post(`/courses/${course._id}/assignments`, { ...f, dueDate: f.dueDate ? new Date(f.dueDate).toISOString() : undefined, maxPoints: Number(f.maxPoints), attachments: files.map((x) => ({ name: x.name, url: x.url, size: x.size, mime: x.mime })) }); toast.success('Assignment posted'); setOpen(false); setFiles([]); reload(); } catch (er) { toast.error(er); } }}>
        <Field label="Title"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required /></Field><Field label="Instructions"><Textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <div className="grid g2" style={{ gap: 12 }}><Field label="Due"><DateTimeInput defaultTime="23:59" value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} /></Field><Field label="Max points"><Input type="number" min="1" value={f.maxPoints} onChange={(e) => setF({ ...f, maxPoints: e.target.value })} /></Field></div>
        <Field label="Reference files (optional)"><div className="col gap-sm">{files.map((x, i) => <FileDrop key={x.url} purpose="attachment" value={x} onChange={(n) => setFiles(files.flatMap((y, yi) => (yi === i ? (n ? [n] : []) : [y])))} />)}{files.length < 5 && <FileDrop purpose="attachment" compact label="Attach a file" value={null} onChange={(n) => n && setFiles([...files, n])} />}</div></Field>
        <div className="row end gap"><Button variant="ghost" type="button" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit">Post</Button></div></form></Modal>}
      {view && <Modal title={`Submissions: ${view.title}`} onClose={() => setView(null)} wide>
        {subs.loading ? <Skeleton h={80} /> : subs.data.submissions.length === 0 ? <EmptyState title="No submissions yet" /> : subs.data.submissions.map((s) => <div key={s._id} className="timeline-item" style={{ alignItems: 'center' }}><Avatar name={`${s.student.firstName} ${s.student.lastName}`} /><span className="grow"><b>{s.student.firstName} {s.student.lastName}</b><div className="small"><a href={assetUrl(s.fileUrl)} target="_blank" rel="noreferrer noopener">{s.fileName || 'Open work'}</a> · <span className="muted">{timeAgo(s.updatedAt)}</span></div></span>{s.status === 'graded' ? <Badge tone="ok">{s.points}/{view.maxPoints}</Badge> : <Badge tone="warn">needs grading</Badge>}<Button size="sm" variant="ghost" onClick={() => setGrading(s)}>Grade</Button></div>)}
      </Modal>}
      {grading && <GradeModal course={course} assignment={view} sub={grading} onClose={() => setGrading(null)} onSaved={subs.reload} />}
    </>
  );
}

/* ---------- Live classes: schedule, recordings, AI summary and quiz ---------- */
function Live({ course, reload }) {
  const toast = useToast(); const nav = useNavigate();
  const [f, setF] = useState({ title: '', scheduledAt: '' });
  const [sum, setSum] = useState(null);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(null);
  const act = (liveId, verb) => api.patch(`/courses/${course._id}/live/${liveId}/${verb}`).then(() => { reload(); if (verb === 'start') nav(`/live/${course._id}/${liveId}`); }).catch(toast.error);
  const rec = (l) => l.recording?.status || 'none';
  const processing = course.liveSessions.some((l) => rec(l) === 'processing');
  useEffect(() => { if (!processing) return undefined; const t = setInterval(reload, 6000); return () => clearInterval(t); }, [processing, reload]);
  const publish = async (l) => { setBusy(l._id); try { await api.post(`/courses/${course._id}/live/${l._id}/recording/finalize`, {}); toast.success('Recording published as a lesson'); reload(); } catch (e) { toast.error(e); } finally { setBusy(null); } };
  const quiz = async (l) => { setBusy(`q${l._id}`); try { setDraft((await api.post(`/ai/live/${course._id}/${l._id}/quiz`, { count: 5 })).draft); } catch (e) { toast.error(e); } finally { setBusy(null); } };
  return (
    <div className="grid" style={{ gridTemplateColumns: '1fr 1.5fr' }}>
      <Card><h3>Schedule a live class</h3>
        <form onSubmit={async (e) => { e.preventDefault(); try { await api.post(`/courses/${course._id}/live`, { title: f.title, scheduledAt: new Date(f.scheduledAt).toISOString() }); toast.success('Class scheduled. Learners were notified.'); setF({ title: '', scheduledAt: '' }); reload(); } catch (er) { toast.error(er); } }}>
          <Field label="Title"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required /></Field><Field label="Date & time"><DateTimeInput value={f.scheduledAt} onChange={(e) => setF({ ...f, scheduledAt: e.target.value })} required /></Field><Button type="submit" icon={LuVideo}>Schedule</Button></form>
        <p className="tiny faint mt">Classes are recorded automatically from your browser. When you press <b>End class</b>, the recording is saved to Lessons for everyone enrolled.</p></Card>
      <div className="col gap">{course.liveSessions.length === 0 ? <EmptyState icon={LuVideo} title="No live classes" /> : course.liveSessions.map((l) => (
        <Card key={l._id}><div className="row between wrap gap"><div><b>{l.title}</b><div className="muted small">{fmtDateTime(l.scheduledAt)}</div></div>
          <div className="row gap-sm wrap"><Badge tone={l.status === 'live' ? 'bad' : undefined}>{l.status}</Badge>
            {l.status === 'scheduled' && <Button size="sm" icon={LuPlay} onClick={() => act(l._id, 'start')}>Start</Button>}
            {l.status === 'live' && <><Button size="sm" onClick={() => nav(`/live/${course._id}/${l._id}`)}>Rejoin</Button><Button size="sm" variant="danger" icon={LuSquare} onClick={() => act(l._id, 'end')}>End</Button></>}
            <button className="icon-btn" aria-label="Delete" onClick={() => api.del(`/courses/${course._id}/live/${l._id}`).then(reload).catch(toast.error)}><LuTrash2 /></button></div></div>
          {l.status === 'ended' && (
            <div className="row gap-sm wrap mt">
              {rec(l) === 'ready' && <Link className="btn btn-soft btn-sm" to={`/learn/${course._id}?lesson=${l.recording.lessonId}`}><LuPlay /> Watch recording</Link>}
              {rec(l) === 'processing' && <Badge tone="warn"><span className="spinner" style={{ width: 11, height: 11 }} /> saving recording</Badge>}
              {['recording', 'failed'].includes(rec(l)) && l.recording.bytes > 0 && <Button size="sm" variant="soft" loading={busy === l._id} onClick={() => publish(l)}>Publish partial recording ({fmtBytes(l.recording.bytes)})</Button>}
              {rec(l) === 'none' && <Badge>no recording</Badge>}
              <Button size="sm" variant="ghost" icon={AiMark} onClick={() => setSum(l)}>AI summary</Button>
              <Button size="sm" variant="ghost" icon={LuTarget} loading={busy === `q${l._id}`} onClick={() => quiz(l)}>Quiz from class</Button>
            </div>)}
        </Card>))}</div>
      {sum && <ClassSummary course={course} live={sum} onClose={() => setSum(null)} />}
      {draft && <QuizEditor course={course} initial={draft} onClose={() => setDraft(null)} reload={reload} />}
    </div>
  );
}

/* ---------- Students: roster, exports, at-risk ---------- */
function Students({ course }) {
  const toast = useToast(); const confirm = useConfirm();
  const [page, setPage] = useState(1); const [sort, setSort] = useState('lastActivityAt:desc');
  const roster = useAsync(() => api.get(`/courses/${course._id}/students`, { page, sort, limit: 10 }), [page, sort]);
  const risk = useAsync(() => api.get(`/ai/courses/${course._id}/at-risk`), []);
  const [nudge, setNudge] = useState(null);
  const exp = (format) => api.download(`/courses/${course._id}/export?format=${format}`, `roster.${format}`).catch(toast.error);
  const writeNudge = async (s) => { setNudge({ s, text: null }); try { setNudge({ s, text: (await api.post(`/ai/courses/${course._id}/nudge`, { studentId: s._id })).message }); } catch (e) { toast.error(e); setNudge(null); } };
  const block = async (e) => {
    const blocked = e.status !== 'blocked';
    if (blocked && !(await confirm({ title: 'Suspend access?', message: `${e.student.firstName} will lose access to this course.`, danger: true, confirmText: 'Suspend' }))) return;
    api.patch(`/courses/${course._id}/students/${e.student._id}/block`, { blocked }).then(roster.reload).catch(toast.error);
  };
  return (
    <>
      {risk.data?.students?.filter((r) => r.level !== 'low').length > 0 && (
        <Card className="mb"><div className="card-title"><h3>⚠️ At-risk learners</h3><Badge tone="warn">early warning</Badge></div>
          {risk.data.students.filter((r) => r.level !== 'low').slice(0, 5).map((r) => <div key={r.student._id} className="timeline-item" style={{ alignItems: 'center' }}><div className={`risk ${r.level}`}>{Math.round(r.score * 100)}</div><span className="grow"><b>{r.student.firstName} {r.student.lastName}</b><div className="muted tiny">{r.reasons.join(' · ') || 'Slowing down'}</div></span><Button size="sm" variant="soft" icon={LuMail} onClick={() => writeNudge(r.student)}>Draft message</Button></div>)}</Card>)}
      <div className="row between mb wrap gap"><span className="muted">Roster</span><div className="row gap-sm"><Button size="sm" variant="ghost" icon={LuDownload} onClick={() => exp('csv')}>CSV</Button><Button size="sm" variant="ghost" icon={LuDownload} onClick={() => exp('xlsx')}>Excel</Button><Button size="sm" variant="ghost" icon={LuDownload} onClick={() => exp('pdf')}>PDF</Button></div></div>
      {roster.error ? <ErrorState error={roster.error} onRetry={roster.reload} /> : !roster.data ? <Skeleton h={200} /> : (
        <>
          <DataTable sort={sort} onSort={setSort} rows={roster.data.items} rowKey="_id" empty={<EmptyState icon={LuUsers} title="No learners yet" />} columns={[
            { key: 'student', header: 'Learner', render: (e) => e.student ? <div className="row gap"><Avatar name={`${e.student.firstName} ${e.student.lastName}`} /><div><b>{e.student.firstName} {e.student.lastName}</b><div className="muted tiny">{e.student.email}</div></div></div> : '—' },
            { key: 'progressPct', header: 'Progress', sortable: true, render: (e) => <div style={{ minWidth: 120 }}><Progress value={e.progressPct} /><span className="tiny muted">{e.progressPct}%</span></div> },
            { key: 'quizAverage', header: 'Quiz avg', render: (e) => e.quizAttempts ? `${e.quizAverage}%` : '—' },
            { key: 'grade', header: 'Grade' },
            { key: 'lastActivityAt', header: 'Last active', sortable: true, render: (e) => timeAgo(e.lastActivityAt) },
            { key: 'status', header: 'Status', render: (e) => <Badge tone={e.status === 'completed' ? 'ok' : e.status === 'blocked' ? 'bad' : 'brand'}>{e.status}</Badge> },
            { key: 'a', header: '', render: (e) => <Button size="sm" variant="ghost" onClick={() => block(e)}>{e.status === 'blocked' ? 'Restore' : 'Suspend'}</Button> },
          ]} />
          <Pagination meta={roster.data.meta} onPage={setPage} />
        </>)}
      {nudge && <Modal title={`Message for ${nudge.s.firstName}`} onClose={() => setNudge(null)}>{nudge.text === null ? <Skeleton h={100} /> : <><p style={{ whiteSpace: 'pre-wrap' }}>{nudge.text}</p><div className="row end gap"><Button variant="ghost" onClick={() => navigator.clipboard.writeText(nudge.text).then(() => toast.success('Copied'))}>Copy</Button><a className="btn btn-primary" href={`mailto:${nudge.s.email}?subject=Checking in&body=${encodeURIComponent(nudge.text)}`}>Open in email</a></div></>}</Modal>}
    </>
  );
}

/* ---------- Insights: lesson funnel + hardest questions ---------- */
function Insights({ course }) {
  const { data: d, error, reload } = useAsync(() => api.get(`/courses/${course._id}/insights`), [course._id]);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!d) return <Skeleton h={260} r={16} />;
  return (
    <>
      <div className="grid g3 mb">
        <Card><div className="muted small">Enrolled learners</div><div style={{ font: '800 2rem var(--display)' }}>{d.enrolled}</div></Card>
        <Card><div className="muted small">Completion rate</div><div style={{ font: '800 2rem var(--display)' }}>{d.completionRate}%</div></Card>
        <Card><div className="muted small">Quizzes taken</div><div style={{ font: '800 2rem var(--display)' }}>{d.quizzes.reduce((s, q) => s + q.attempts, 0)}</div></Card>
      </div>
      <div className="grid g2">
        <Card><div className="card-title"><h3>Lesson completion funnel</h3><span className="muted small">Where do learners drop off?</span></div>
          {d.lessons.length === 0 ? <EmptyState title="No lessons yet" /> : <BarList items={d.lessons.map((l, i) => ({ label: `${i + 1}. ${l.name}`, value: l.percent }))} />}</Card>
        <Card><div className="card-title"><h3>Hardest quiz questions</h3><span className="muted small">Lowest % answered correctly</span></div>
          {d.quizzes.every((q) => q.hardest.length === 0) ? <EmptyState title="No quiz data yet" text="Insights appear after learners attempt quizzes." /> : d.quizzes.filter((q) => q.hardest.length).map((q) => (
            <div key={q.quizId} className="mb"><div className="row between small"><b>{q.title}</b><span className="muted">avg {q.average}% · pass {q.passRate}%</span></div>
              <div className="mt"><BarList color="#ef4444" items={q.hardest.map((h) => ({ label: h.question, value: h.correctRate }))} /></div></div>))}
        </Card>
      </div>
    </>
  );
}

/* ---------- Announcements ---------- */
function Announce({ course }) {
  const toast = useToast(); const confirm = useConfirm();
  const { data, reload } = useAsync(() => api.get(`/courses/${course._id}/announcements`), [course._id]);
  const [f, setF] = useState({ title: '', body: '', email: false });
  const [busy, setBusy] = useState(false);
  return (
    <div className="grid" style={{ gridTemplateColumns: '1fr 1.3fr' }}>
      <Card><h3>Post an announcement</h3>
        <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { const r = await api.post(`/courses/${course._id}/announcements`, f); toast.success(`Sent to ${r.recipients} learner${r.recipients === 1 ? '' : 's'}`); setF({ title: '', body: '', email: false }); reload(); } catch (er) { toast.error(er); } finally { setBusy(false); } }}>
          <Field label="Title"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required maxLength={140} /></Field>
          <Field label="Message"><Textarea value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} required maxLength={3000} /></Field>
          <label className="row gap-sm mb small"><input type="checkbox" checked={f.email} onChange={(e) => setF({ ...f, email: e.target.checked })} /> Also send by e-mail (to learners with e-mail notifications on)</label>
          <Button type="submit" icon={LuMegaphone} loading={busy}>Send to all learners</Button>
        </form></Card>
      <div className="col gap">{!data ? <Skeleton h={100} r={16} /> : data.announcements.length === 0 ? <EmptyState icon={LuMegaphone} title="No announcements yet" /> : data.announcements.map((a) => (
        <Card key={a._id}><div className="row between wrap gap"><b>{a.title}</b><span className="row gap-sm faint small">{timeAgo(a.createdAt)}<button className="icon-btn" aria-label="Delete announcement" onClick={async () => { if (await confirm({ title: 'Delete announcement?', message: a.title, danger: true, confirmText: 'Delete' })) api.del(`/courses/${course._id}/announcements/${a._id}`).then(reload).catch(toast.error); }}><LuTrash2 /></button></span></div><p className="muted small" style={{ whiteSpace: 'pre-wrap', margin: '6px 0 0' }}>{a.body}</p></Card>))}</div>
    </div>
  );
}

export default function CourseManage({ id }) {
  const { data, error, loading, reload } = useAsync(() => api.get(`/courses/${id}`), [id]);
  const [tab, setTab] = useState('overview');
  if (loading && !data) return <Skeleton h={400} r={20} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const c = data.course;
  if (!data.access.manages) return <ErrorState error={new Error('You do not manage this course')} />;
  return (
    <>
      <PageHeader title={c.name} subtitle={`${c.enrollmentCount} learners · ${c.sessions.length} lessons · ${c.quizzes.length} quizzes`} actions={<><Badge tone={c.status === 'published' ? 'ok' : 'warn'}>{c.status}</Badge><Link to={`/learn/${c._id}`} className="btn btn-ghost">Open as learner</Link></>} />
      <Tabs value={tab} onChange={setTab} tabs={[
        { id: 'overview', label: 'Overview', icon: LuSettings2 }, { id: 'lessons', label: 'Lessons', icon: LuListVideo, count: c.sessions.length }, { id: 'quizzes', label: 'Quizzes', icon: LuTarget, count: c.quizzes.length },
        { id: 'assignments', label: 'Assignments', icon: LuFileText, count: c.assignments.length }, { id: 'live', label: 'Live', icon: LuVideo, count: c.liveSessions.length }, { id: 'students', label: 'Learners', icon: LuUsers, count: c.enrollmentCount }, { id: 'insights', label: 'Insights', icon: LuChartColumn }, { id: 'announce', label: 'Announce', icon: LuMegaphone },
      ]} />
      {tab === 'overview' && <Overview course={c} reload={reload} />}
      {tab === 'lessons' && <Lessons course={c} reload={reload} />}
      {tab === 'quizzes' && <Quizzes course={c} reload={reload} />}
      {tab === 'assignments' && <Assignments course={c} reload={reload} />}
      {tab === 'live' && <Live course={c} reload={reload} />}
      {tab === 'students' && <Students course={c} />}
      {tab === 'insights' && <Insights course={c} />}
      {tab === 'announce' && <Announce course={c} />}
    </>
  );
}
