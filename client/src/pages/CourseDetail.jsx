import { useEffect, useState } from 'react';
import { LuCheck, LuListVideo, LuUsers, LuClock, LuTarget, LuFileText, LuLock, LuPlay, LuSettings2, LuAward } from 'react-icons/lu';
import { Link, useNavigate } from '../lib/router';
import { api } from '../lib/api';
import { openRazorpayCheckout } from '../lib/razorpay';
import { sound } from '../lib/sound';
import { useAuth, useToast } from '../lib/contexts';
import { useAsync, fmtMoney } from '../lib/hooks';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, Pagination, Skeleton, Stars, Textarea } from '../components/ui';
import RazorpayDemoModal from '../components/RazorpayDemoModal';
import { timeAgo } from '../lib/hooks';

function Reviews({ courseId, canReview, isManager, onChange }) {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const { data, reload } = useAsync(() => api.get(`/courses/${courseId}/reviews`, { page, limit: 5 }), [courseId, page]);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState({});
  useEffect(() => { if (data?.mine) { setRating(data.mine.rating); setComment(data.mine.comment || ''); } }, [data?.mine?._id]); // eslint-disable-line
  if (!data) return <Card><Skeleton h={120} r={12} /></Card>;
  const { summary } = data;
  const submit = async (e) => {
    e.preventDefault(); if (!rating) return toast.info('Pick a star rating first'); setBusy(true);
    try { const r = await api.post(`/courses/${courseId}/reviews`, { rating, comment }); toast.success('Thanks for your review!'); toast.reward(r.reward); reload(); onChange?.(); } catch (er) { toast.error(er); } finally { setBusy(false); }
  };
  return (
    <Card>
      <h3>Learner reviews</h3>
      <div className="row gap-lg wrap mb">
        <div style={{ textAlign: 'center', minWidth: 110 }}><div style={{ font: '800 2.6rem var(--display)', lineHeight: 1 }}>{summary.count ? Number(summary.avg).toFixed(1) : '–'}</div><Stars value={summary.avg} /><div className="muted tiny">{summary.count} review{summary.count === 1 ? '' : 's'}</div></div>
        <div className="col gap-sm grow" style={{ minWidth: 200 }}>{[5, 4, 3, 2, 1].map((n) => <div key={n} className="rate-bar"><span>{n}★</span><div className="progress"><i style={{ width: `${summary.count ? (summary.distribution[n] / summary.count) * 100 : 0}%`, background: '#f59e0b' }} /></div><span>{summary.distribution[n]}</span></div>)}</div>
      </div>
      {canReview && (
        <form onSubmit={submit} className="card" style={{ background: 'var(--surface-2)', marginBottom: 16 }}>
          <b className="small">{data.mine ? 'Update your review' : 'Rate this course'}</b>
          <div className="mt"><Stars value={rating} onChange={setRating} size={26} /></div>
          <div className="mt"><Textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} placeholder="What did you like? What could be better? (optional)" style={{ minHeight: 80 }} /></div>
          <div className="row gap mt"><Button type="submit" loading={busy} disabled={!rating}>{data.mine ? 'Update review' : 'Submit review'}</Button>{data.mine && <Button type="button" variant="ghost" onClick={() => api.del(`/courses/${courseId}/reviews/mine`).then(() => { setRating(0); setComment(''); reload(); onChange?.(); }).catch(toast.error)}>Delete</Button>}</div>
        </form>)}
      {data.items.length === 0 ? <p className="muted small">No reviews yet. Be the first to share your experience.</p> : data.items.map((r) => (
        <div key={r._id} className="timeline-item" style={{ alignItems: 'start' }}>
          <Avatar name={r.student?.name || 'Learner'} src={r.student?.avatarUrl} />
          <div className="grow"><div className="row gap-sm wrap"><b className="small">{r.student?.name || 'Learner'}</b><Stars value={r.rating} size={14} /><span className="faint tiny">{timeAgo(r.createdAt)}</span></div>
            {r.comment && <p className="muted small" style={{ margin: '4px 0 0', whiteSpace: 'pre-wrap' }}>{r.comment}</p>}
            {r.reply?.text && <div className="card" style={{ marginTop: 8, padding: 12, background: 'var(--grad-soft)' }}><b className="tiny" style={{ color: 'var(--brand)' }}>Instructor reply</b><p className="small" style={{ margin: '2px 0 0' }}>{r.reply.text}</p></div>}
            {isManager && !r.reply?.text && <div className="row gap-sm mt"><input className="input" placeholder="Reply to this review…" value={reply[r._id] || ''} onChange={(e) => setReply({ ...reply, [r._id]: e.target.value })} /><Button size="sm" variant="soft" disabled={!reply[r._id]?.trim()} onClick={() => api.patch(`/courses/${courseId}/reviews/${r._id}/reply`, { text: reply[r._id] }).then(reload).catch(toast.error)}>Reply</Button></div>}
          </div>
        </div>))}
      <Pagination meta={data.meta} onPage={setPage} />
    </Card>
  );
}

export default function CourseDetail({ id }) {
  const { user } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api.get(`/courses/${id}`), [id, user?._id]);
  const [busy, setBusy] = useState(false);
  const [demoOrder, setDemoOrder] = useState(null);

  if (loading && !data) return <div className="container" style={{ padding: '40px 20px' }}><Skeleton h={220} r={24} /><div className="mt"><Skeleton h={20} w="60%" /></div></div>;
  if (error) return <div className="container"><ErrorState error={error} onRetry={reload} /></div>;
  const { course: c, access, enrollment } = data;

  const confirmPayment = async (payload) => {
    await api.post('/payments/confirm', payload);
    setDemoOrder(null);
    sound.reward();
    toast.success('Payment confirmed. You are enrolled!');
    nav(`/learn/${id}`, { replace: true });
  };

  const enroll = async () => {
    if (!user) return nav(`/login?next=/courses/${id}`);
    setBusy(true);
    try {
      if (c.isFree) {
        await api.post(`/courses/${id}/enroll`);
        sound.reward();
        toast.success('Enrolled! Happy learning.');
        nav(`/learn/${id}`);
        return;
      }
      const order = await api.post(`/payments/checkout/${id}`);
      if (order.provider === 'demo') {
        setBusy(false);
        setDemoOrder(order);
        return;
      }
      const payment = await openRazorpayCheckout(order);
      if (!payment) {
        setBusy(false);
        return;
      }
      await confirmPayment(payment);
    } catch (e) {
      toast.error(e);
      setBusy(false);
    }
  };

  return (
    <>
      <section style={{ background: 'var(--grad)', color: '#fff', padding: '48px 0 90px' }}>
        <div className="container">
          <div className="row gap-sm wrap mb">{c.category && <Badge className="" >{c.category}</Badge>}<Badge style={{ textTransform: 'capitalize' }}>{c.level}</Badge></div>
          <h1 style={{ color: '#fff', maxWidth: 760 }}>{c.name}</h1>
          <p style={{ maxWidth: 720, opacity: .92, fontSize: '1.08rem' }}>{c.highlight || c.description?.slice(0, 180)}</p>
          <div className="row gap-lg wrap small" style={{ opacity: .95 }}>
            {c.ratingCount > 0 && <span className="row gap-sm"><Stars value={c.ratingAvg} size={15} /> {Number(c.ratingAvg).toFixed(1)} ({c.ratingCount})</span>}
            <span className="row gap-sm"><LuUsers /> {c.enrollmentCount} learners</span><span className="row gap-sm"><LuListVideo /> {c.sessions.length} lessons</span>
            <span className="row gap-sm"><LuTarget /> {c.quizzes.length} quizzes</span>{c.durationHours > 0 && <span className="row gap-sm"><LuClock /> {c.durationHours}h</span>}
            <span>By <b>{c.instructor?.firstName} {c.instructor?.lastName}</b></span>
          </div>
        </div>
      </section>
      <div className="container" style={{ marginTop: -56, paddingBottom: 60 }}>
        <div className="player">
          <div className="col gap">
            <Card><h3>About this course</h3><p className="muted" style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{c.description || 'No description provided.'}</p></Card>
            {c.syllabus && <Card><h3>Syllabus</h3><p className="muted" style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{c.syllabus}</p></Card>}
            <Card>
              <h3>Course content</h3>
              {c.sessions.length + c.quizzes.length === 0 ? <EmptyState title="Content coming soon" text="The instructor is still preparing lessons." /> : (
                <div className="col">
                  {c.sessions.map((s, i) => (
                    access.manages || access.enrolled
                      ? <Link key={s._id} to={`/learn/${c._id}?lesson=${s._id}`} className="timeline-item" style={{ color: 'inherit', textDecoration: 'none' }}><span className="faint">{String(i + 1).padStart(2, '0')}</span><span className="grow">{s.name}</span><LuPlay style={{ color: 'var(--brand)' }} /></Link>
                      : <div key={s._id} className="timeline-item"><span className="faint">{String(i + 1).padStart(2, '0')}</span><span className="grow">{s.name}</span><LuLock className="faint" /></div>
                  ))}
                  {c.quizzes.map((q) => <div key={q._id} className="timeline-item"><LuTarget style={{ color: 'var(--brand)' }} /><span className="grow">{q.title}</span><span className="faint small">{q.questionCount} questions</span></div>)}
                </div>
              )}
            </Card>
            <Reviews courseId={c._id} canReview={access.enrolled && user?.role === 'student' && (enrollment?.progressPct || 0) >= 10} isManager={access.manages} onChange={reload} />
          </div>
          <Card className="glass course-aside">
            <div className="price" style={{ fontSize: '1.8rem' }}>{c.isFree ? 'Free' : fmtMoney(c.price)}</div>
            <div className="col gap mt">
              {access.manages ? (
                <Link to={`/instructor/courses/${c._id}`} className="btn btn-primary btn-block btn-lg"><LuSettings2 /> Manage course</Link>
              ) : access.enrolled ? (
                <Link to={`/learn/${c._id}`} className="btn btn-primary btn-block btn-lg"><LuPlay /> {enrollment?.progressPct ? `Continue (${enrollment.progressPct}%)` : 'Start learning'}</Link>
              ) : user && user.role !== 'student' ? (
                <p className="muted small">Only student accounts can enroll.</p>
              ) : (
                <Button size="lg" block loading={busy} onClick={enroll}>{c.isFree ? 'Enroll for free' : 'Buy & enroll'}</Button>
              )}
            </div>
            <hr className="divider" />
            <ul className="col gap-sm small muted" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {['AI tutor with cited answers', 'Live classes & recordings', 'Quizzes with instant feedback', 'Certificate with QR verification'].map((t) => <li key={t} className="row gap-sm"><LuCheck style={{ color: 'var(--ok)' }} />{t}</li>)}
            </ul>
          </Card>
        </div>
      </div>
      {demoOrder && (
        <RazorpayDemoModal
          order={demoOrder}
          onCancel={() => setDemoOrder(null)}
          onConfirm={(payload) => confirmPayment(payload).catch((e) => { toast.error(e); throw e; })}
        />
      )}
    </>
  );
}
