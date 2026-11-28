import { useEffect, useState } from 'react';
import { LuBookOpen, LuClock, LuUsers, LuListVideo, LuSearchX, LuSlidersHorizontal, LuStar } from 'react-icons/lu';
import { Link, useSearchParams } from '../lib/router';
import { api } from '../lib/api';
import { useAsync, useDebounced, fmtMoney } from '../lib/hooks';
import { assetUrl } from '../lib/assets';
import { Badge, Chips, EmptyState, ErrorState, Pagination, SearchBox, Select, SkeletonCards } from '../components/ui';

const GRADS = ['linear-gradient(135deg,#6366f1,#8b5cf6)', 'linear-gradient(135deg,#06b6d4,#6366f1)', 'linear-gradient(135deg,#8b5cf6,#ec4899)', 'linear-gradient(135deg,#10b981,#06b6d4)', 'linear-gradient(135deg,#f59e0b,#ef4444)'];
const hash = (s = '') => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

export function CourseCard({ course: c, to }) {
  return (
    <Link to={to || `/courses/${c._id}`} className="card card-hover course-card">
      <div className="course-thumb" style={{ background: GRADS[hash(c.category || c.name) % GRADS.length] }}>
        {c.thumbnailUrl ? <img src={assetUrl(c.thumbnailUrl)} alt="" loading="lazy" /> : <LuBookOpen />}
        {c.category && <Badge>{c.category}</Badge>}
      </div>
      <div className="course-body">
        <h3 className="trunc">{c.name}</h3>
        <p className="muted small" style={{ margin: 0, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', minHeight: '2.6em' }}>{c.description || 'No description yet.'}</p>
        <div className="course-meta">
          {c.lessonCount != null && <span><LuListVideo /> {c.lessonCount} lessons</span>}
          <span><LuUsers /> {c.enrollmentCount ?? 0}</span>
          {c.ratingCount > 0 && <span style={{ color: '#d97706' }}><LuStar style={{ fill: '#f59e0b' }} /> {Number(c.ratingAvg).toFixed(1)} ({c.ratingCount})</span>}
          {c.level && <span style={{ textTransform: 'capitalize' }}><LuClock /> {c.level}</span>}
        </div>
        <div className="row between" style={{ marginTop: 'auto', paddingTop: 8 }}>
          <span className="small muted trunc">{c.instructor?.name || ''}</span>
          <span className="price">{c.isFree ? <Badge tone="ok">Free</Badge> : fmtMoney(c.price)}</span>
        </div>
      </div>
    </Link>
  );
}

export default function Catalog() {
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get('q') || '');
  const [category, setCategory] = useState('');
  const [level, setLevel] = useState('');
  const [price, setPrice] = useState('');
  const [sort, setSort] = useState('createdAt:desc');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  useEffect(() => { setPage(1); }, [dq, category, level, price, sort]);

  const cats = useAsync(() => api.get('/courses/categories'), []);
  const { data, error, loading, reload } = useAsync(
    () => api.get('/courses', { q: dq, category, level, isFree: price === '' ? undefined : price === 'free', sort, page, limit: 9 }),
    [dq, category, level, price, sort, page]
  );

  return (
    <div className="container" style={{ padding: '36px 20px 60px' }}>
      <div className="page-head"><div><h1>Explore courses</h1><p className="muted">Learn from instructors, with an AI tutor beside you.</p></div></div>
      <div className="card mb" style={{ padding: 16 }}>
        <div className="row gap wrap">
          <div className="grow" style={{ minWidth: 220 }}><SearchBox value={q} onChange={setQ} placeholder="Search by title, topic or category…" /></div>
          <Select value={level} onChange={(e) => setLevel(e.target.value)} style={{ width: 160 }} aria-label="Level"><option value="">All levels</option><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></Select>
          <Select value={price} onChange={(e) => setPrice(e.target.value)} style={{ width: 140 }} aria-label="Price"><option value="">Any price</option><option value="free">Free</option><option value="paid">Paid</option></Select>
          <Select value={sort} onChange={(e) => setSort(e.target.value)} style={{ width: 180 }} aria-label="Sort"><option value="createdAt:desc">Newest</option><option value="enrollmentCount:desc">Most popular</option><option value="ratingAvg:desc">Top rated</option><option value="price:asc">Price: low to high</option><option value="name:asc">Name A–Z</option></Select>
        </div>
        {cats.data?.categories?.length > 0 && <div className="mt"><Chips value={category} onChange={setCategory} options={[{ value: '', label: 'All' }, ...cats.data.categories.map((c) => ({ value: c, label: c }))]} /></div>}
      </div>
      {loading && !data ? <SkeletonCards n={6} /> : error ? <ErrorState error={error} onRetry={reload} /> : data.items.length === 0 ? (
        <EmptyState icon={LuSearchX} title="No courses match your filters" text="Try a different search term or clear some filters." action={<button className="btn btn-ghost" onClick={() => { setQ(''); setCategory(''); setLevel(''); setPrice(''); }}><LuSlidersHorizontal /> Clear filters</button>} />
      ) : (
        <>
          <div className="auto-grid" style={{ opacity: loading ? .6 : 1, transition: 'opacity .2s' }}>{data.items.map((c) => <CourseCard key={c._id} course={c} />)}</div>
          <Pagination meta={data.meta} onPage={setPage} />
        </>
      )}
    </div>
  );
}
