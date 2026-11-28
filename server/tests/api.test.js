require('./setup');
const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { createApp } = require('../src/app');
const User = require('../src/models/User');
const totp = require('../src/utils/totp');

let mongod, app;
const H = { 'X-Requested-With': 'edustack' };

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  app = createApp();
});
afterAll(async () => { await mongoose.disconnect(); await mongod.stop(); });

async function makeUser(role, email) {
  return User.create({ username: email.split('@')[0], email, firstName: 'T', lastName: role, role, passwordHash: await bcrypt.hash('Passw0rd!', 4) });
}
async function login(email) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email, password: 'Passw0rd!' });
  expect(res.status).toBe(200);
  return agent;
}

describe('security', () => {
  test('legacy hardcoded admin credentials are rejected', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'admin@example.com', password: 'admin123' });
    expect(res.status).toBe(401);
  });
  test('session cookie is httpOnly', async () => {
    await makeUser('student', 's1@test.dev');
    const res = await request(app).post('/api/auth/login').send({ email: 's1@test.dev', password: 'Passw0rd!' });
    expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly/i);
  });
  test('mongo operator injection in login is neutralised', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: { $gt: '' }, password: 'x' });
    expect(res.status).toBe(400);
  });
  test('cookie-authenticated writes need the CSRF header', async () => {
    await makeUser('instructor', 'i1@test.dev');
    const agent = await login('i1@test.dev');
    const res = await agent.post('/api/courses').send({ name: 'No header' });
    expect(res.status).toBe(403);
  });
  test('students cannot hit admin routes; anonymous gets 401', async () => {
    const student = await login('s1@test.dev');
    expect((await student.get('/api/admin/stats')).status).toBe(403);
    expect((await request(app).get('/api/admin/stats')).status).toBe(401);
  });
  test('blocked users lose access immediately', async () => {
    await makeUser('student', 'b1@test.dev');
    const agent = await login('b1@test.dev');
    await User.updateOne({ email: 'b1@test.dev' }, { isBlocked: true });
    expect((await agent.get('/api/auth/me')).status).toBe(403);
  });
});

describe('course lifecycle and quiz grading', () => {
  let courseId, quizId;
  test('instructor creates, fills and publishes a course', async () => {
    const ins = await login('i1@test.dev');
    const c = await ins.post('/api/courses').set(H).send({ name: 'Intro to Testing', category: 'Dev' });
    expect(c.status).toBe(201);
    courseId = c.body.data.course._id;

    expect((await ins.patch(`/api/courses/${courseId}/status`).set(H).send({ status: 'published' })).status).toBe(400);

    const q = await ins.post(`/api/courses/${courseId}/quizzes`).set(H).send({
      title: 'Basics', passPercent: 50, maxAttempts: 2,
      questions: [{ question: '1+1?', options: ['1', '2'], correctIndex: 1 }, { question: '2+2?', options: ['4', '5'], correctIndex: 0 }],
    });
    expect(q.status).toBe(200);
    quizId = q.body.data.quiz._id;
    expect((await ins.patch(`/api/courses/${courseId}/status`).set(H).send({ status: 'published' })).status).toBe(200);
  });

  test('catalog lists published course; visitors never see quiz questions', async () => {
    const list = await request(app).get('/api/courses?q=testing');
    expect(list.body.data.items).toHaveLength(1);
    const detail = await request(app).get(`/api/courses/${courseId}`);
    expect(detail.body.data.course.quizzes[0].questions).toBeUndefined();
  });

  test('learners must enroll; quiz is graded on the server; answers hidden until submit', async () => {
    const st = await login('s1@test.dev');
    expect((await st.get(`/api/courses/${courseId}/quizzes/${quizId}`)).status).toBe(403);
    expect((await st.post(`/api/courses/${courseId}/enroll`).set(H)).status).toBe(201);
    expect((await st.post(`/api/courses/${courseId}/enroll`).set(H)).status).toBe(409);

    const quiz = await st.get(`/api/courses/${courseId}/quizzes/${quizId}`);
    expect(quiz.status).toBe(200);
    expect(JSON.stringify(quiz.body)).not.toMatch(/correctIndex/);

    const sub = await st.post(`/api/courses/${courseId}/quizzes/${quizId}/submit`).set(H).send({ answers: [1, 0] });
    expect(sub.body.data.attempt.percentage).toBe(100);
    expect(sub.body.data.attempt.passed).toBe(true);
    expect(sub.body.data.attemptsRemaining).toBe(1);

    await st.post(`/api/courses/${courseId}/quizzes/${quizId}/submit`).set(H).send({ answers: [0, 1] });
    const third = await st.post(`/api/courses/${courseId}/quizzes/${quizId}/submit`).set(H).send({ answers: [1, 0] });
    expect(third.status).toBe(403); // attempt limit enforced
  });

  test("another instructor cannot edit someone else's course", async () => {
    await makeUser('instructor', 'i2@test.dev');
    const other = await login('i2@test.dev');
    expect((await other.put(`/api/courses/${courseId}`).set(H).send({ name: 'Hijacked' })).status).toBe(403);
  });
});

describe('engagement features', () => {
  let courseId, lessonId;
  beforeAll(async () => {
    const ins = await login('i1@test.dev');
    const c = await ins.post('/api/courses').set(H).send({ name: 'Engagement 101', category: 'Dev' });
    courseId = c.body.data.course._id;
    const l = await ins.post(`/api/courses/${courseId}/sessions`).set(H).send({ name: 'Intro', url: 'https://example.com/v.mp4', transcript: 'Streaks and badges keep learners motivated.' });
    lessonId = l.body.data.session._id;
    await ins.patch(`/api/courses/${courseId}/status`).set(H).send({ status: 'published' });
    await makeUser('student', 'g1@test.dev');
  });

  test('completing a lesson awards XP once and shows up in the leaderboard', async () => {
    const st = await login('g1@test.dev');
    await st.post(`/api/courses/${courseId}/enroll`).set(H);
    const first = await st.put(`/api/courses/${courseId}/sessions/${lessonId}/complete`).set(H);
    expect(first.body.data.reward.xp).toBeGreaterThanOrEqual(10);
    expect(first.body.data.reward.badges.map((b) => b.key)).toContain('first_lesson');
    const again = await st.put(`/api/courses/${courseId}/sessions/${lessonId}/complete`).set(H);
    expect(again.body.data.reward).toBeNull();
    const me = await st.get('/api/gamification/me');
    expect(me.body.data.xp).toBe(first.body.data.reward.totalXp);
    const lb = await st.get('/api/gamification/leaderboard?scope=all');
    expect(lb.body.data.me.name).toMatch(/^T /);
  });

  test('reviews: need progress, upsert, and update the course rating', async () => {
    const st = await login('g1@test.dev');
    const r = await st.post(`/api/courses/${courseId}/reviews`).set(H).send({ rating: 5, comment: 'Great' });
    expect(r.status).toBe(200);
    await st.post(`/api/courses/${courseId}/reviews`).set(H).send({ rating: 3 });
    const list = await request(app).get(`/api/courses/${courseId}/reviews`);
    expect(list.body.data.summary.count).toBe(1);
    expect(list.body.data.summary.avg).toBe(3);
  });

  test('announcements reach enrolled learners as notifications', async () => {
    const ins = await login('i1@test.dev');
    expect((await ins.post(`/api/courses/${courseId}/announcements`).set(H).send({ title: 'Hello', body: 'Welcome to the course' })).status).toBe(201);
    const st = await login('g1@test.dev');
    const n = await st.get('/api/users/me/notifications');
    expect(n.body.data.items.some((x) => /Hello/.test(x.title))).toBe(true);
  });

  test('calendar exports a valid .ics file', async () => {
    const st = await login('g1@test.dev');
    const res = await st.get('/api/analytics/calendar.ics');
    expect(res.headers['content-type']).toMatch(/text\/calendar/);
    expect(res.text).toMatch(/BEGIN:VCALENDAR/);
  });
});

describe('two-factor authentication', () => {
  test('setup -> enable -> login needs a code -> replay is rejected', async () => {
    await makeUser('student', 't2fa@test.dev');
    const agent = await login('t2fa@test.dev');
    const setup = await agent.post('/api/auth/2fa/setup').set(H);
    const secret = setup.body.data.secret;
    const code = () => totp.hotp(totp.base32Decode(secret), totp.stepOf(Date.now()));
    expect((await agent.post('/api/auth/2fa/enable').set(H).send({ code: '000000' })).status).toBe(400);
    const c1 = code();
    expect((await agent.post('/api/auth/2fa/enable').set(H).send({ code: c1 })).status).toBe(200);

    const noCode = await request(app).post('/api/auth/login').send({ email: 't2fa@test.dev', password: 'Passw0rd!' });
    expect(noCode.body.requires2fa).toBe(true);
    expect(noCode.headers['set-cookie']).toBeUndefined();
    const replay = await request(app).post('/api/auth/login').send({ email: 't2fa@test.dev', password: 'Passw0rd!', code: c1 });
    expect(replay.status).toBe(401); // same code cannot be reused
    const next = totp.hotp(totp.base32Decode(secret), totp.stepOf(Date.now()) + 1);
    const ok = await request(app).post('/api/auth/login').send({ email: 't2fa@test.dev', password: 'Passw0rd!', code: next });
    expect(ok.status).toBe(200);
  });
});
