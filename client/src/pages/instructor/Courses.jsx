import { useState } from 'react';
import { LuPlus, LuLibrary } from 'react-icons/lu';
import { api } from '../../lib/api';
import { useToast } from '../../lib/contexts';
import { useAsync } from '../../lib/hooks';
import { useNavigate } from '../../lib/router';
import { Badge, Button, EmptyState, ErrorState, Field, Input, Modal, PageHeader, Select, SkeletonCards, Textarea, Chips } from '../../components/ui';
import { CourseCard } from '../Catalog';

export default function InstructorCourses() {
  const nav = useNavigate();
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api.get('/courses/mine'), []);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ name: '', category: '', level: 'beginner', description: '', isFree: true, price: 0 });

  const create = async (e) => {
    e.preventDefault(); setBusy(true);
    try { const r = await api.post('/courses', { ...f, price: f.isFree ? 0 : Number(f.price) }); toast.success('Course created as a draft'); nav(`/instructor/courses/${r.course._id}`); }
    catch (er) { toast.error(er); } finally { setBusy(false); }
  };
  const list = (data?.courses || []).filter((c) => filter === 'all' || c.status === filter);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  return (
    <>
      <PageHeader title="My courses" subtitle="Create, publish and manage your courses." actions={<Button icon={LuPlus} onClick={() => setOpen(true)}>New course</Button>} />
      <div className="mb"><Chips value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'published', label: 'Published' }, { value: 'draft', label: 'Drafts' }, { value: 'archived', label: 'Archived' }]} /></div>
      {loading && !data ? <SkeletonCards n={3} /> : list.length === 0 ? <EmptyState icon={LuLibrary} title="No courses here yet" text="Create a course, add lessons and quizzes, then publish." action={<Button icon={LuPlus} onClick={() => setOpen(true)}>Create course</Button>} /> : (
        <div className="auto-grid">{list.map((c) => <div key={c._id} style={{ position: 'relative' }}><CourseCard to={`/instructor/courses/${c._id}`} course={{ ...c, lessonCount: c.sessions.length }} /><Badge tone={c.status === 'published' ? 'ok' : c.status === 'draft' ? 'warn' : undefined} className="" style={{ position: 'absolute', right: 12, top: 12 }}>{c.status}</Badge></div>)}</div>
      )}
      {open && (
        <Modal title="Create a new course" onClose={() => setOpen(false)}>
          <form onSubmit={create}>
            <Field label="Course title" htmlFor="cn"><Input id="cn" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required minLength={3} maxLength={140} autoFocus /></Field>
            <div className="grid g2" style={{ gap: 12 }}>
              <Field label="Category"><Input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="e.g. Web Development" /></Field>
              <Field label="Level"><Select value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></Select></Field>
            </div>
            <Field label="Description"><Textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} maxLength={4000} /></Field>
            <div className="row gap wrap mb"><label className="row gap-sm"><input type="checkbox" checked={f.isFree} onChange={(e) => setF({ ...f, isFree: e.target.checked })} /> Free course</label>{!f.isFree && <Input type="number" min="1" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} style={{ width: 160 }} placeholder="Price (INR)" required />}</div>
            <div className="row end gap"><Button variant="ghost" type="button" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={busy}>Create draft</Button></div>
          </form>
        </Modal>
      )}
    </>
  );
}
