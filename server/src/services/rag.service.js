// Lightweight retrieval over a single course's own content (BM25-style ranking).
// No vector database needed: course corpora are small, and every answer stays grounded in that course.
const Course = require('../models/Course');

const STOP = new Set('a an the is are was were be been of to in on for and or but with as at by from it this that these those what which who how why when do does did can could should would will you your i me my we our they them their not no yes if then than so such about into over under also just'.split(' '));
const tokenize = (t) => (String(t).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((w) => w.length > 1 && !STOP.has(w));

function chunkText(text, size = 900) {
  const out = [];
  const paras = String(text).split(/\n{2,}|(?<=[.!?])\s+(?=[A-Z])/);
  let buf = '';
  for (const p of paras) {
    if ((buf + p).length > size && buf) { out.push(buf.trim()); buf = ''; }
    buf += `${p} `;
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

const cache = new Map(); // courseId -> { stamp, chunks }

async function buildIndex(courseId) {
  const course = await Course.findById(courseId).select('+sessions.transcript').lean();
  if (!course) return null;
  const stamp = String(course.updatedAt);
  const hit = cache.get(String(courseId));
  if (hit && hit.stamp === stamp) return hit;

  const raw = [];
  raw.push({ label: 'Course overview', text: [course.name, course.description, course.highlight, course.syllabus].filter(Boolean).join('\n') });
  (course.sessions || []).forEach((s) => {
    raw.push({ label: `Lesson: ${s.name}`, text: s.name });
    chunkText(s.transcript || '').forEach((c, i) => raw.push({ label: `Lesson: ${s.name} (part ${i + 1})`, text: c }));
  });
  (course.quizzes || []).forEach((q) => (q.questions || []).forEach((x) => {
    if (x.explanation) raw.push({ label: `Quiz: ${q.title}`, text: `${x.question} ${x.options[x.correctIndex]}. ${x.explanation}` });
  }));
  const chunks = raw.filter((c) => c.text && c.text.trim()).map((c) => ({ ...c, tokens: tokenize(c.text) }));
  const df = new Map();
  chunks.forEach((c) => new Set(c.tokens).forEach((t) => df.set(t, (df.get(t) || 0) + 1)));
  const avgLen = chunks.reduce((s, c) => s + c.tokens.length, 0) / (chunks.length || 1);
  const index = { stamp, chunks, df, avgLen, course: { _id: course._id, name: course.name } };
  if (cache.size > 100) cache.delete(cache.keys().next().value);
  cache.set(String(courseId), index);
  return index;
}

async function retrieve(courseId, query, k = 5) {
  const idx = await buildIndex(courseId);
  if (!idx) return [];
  const q = [...new Set(tokenize(query))];
  const N = idx.chunks.length;
  const k1 = 1.4, b = 0.75;
  return idx.chunks
    .map((c) => {
      const tf = new Map();
      c.tokens.forEach((t) => tf.set(t, (tf.get(t) || 0) + 1));
      let score = 0;
      for (const t of q) {
        const f = tf.get(t);
        if (!f) continue;
        const idf = Math.log(1 + (N - (idx.df.get(t) || 0) + 0.5) / ((idx.df.get(t) || 0) + 0.5));
        score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * c.tokens.length) / idx.avgLen)));
      }
      return { label: c.label, text: c.text, score };
    })
    .filter((c) => c.score > 0)
    .sort((a, b2) => b2.score - a.score)
    .slice(0, k);
}

const invalidate = (courseId) => cache.delete(String(courseId));

module.exports = { retrieve, invalidate, buildIndex };
