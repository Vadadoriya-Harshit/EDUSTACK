require('./setup');
const os = require('os'); const path = require('path');
process.env.UPLOAD_DIR = path.join(os.tmpdir(), `edustack-test-${process.pid}`);
const fs = require('fs');
const { sniff, POLICIES } = require('../src/utils/fileSniff');
const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { createApp } = require('../src/app');
const User = require('../src/models/User');
const H = { 'X-Requested-With': 'edustack' };

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082', 'hex');
const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(4096, 1)]);

describe('file sniffing', () => {
  test('identifies real types and rejects scripts, svg and disguised files', () => {
    expect(sniff(PNG, 'a.png').kind).toBe('image');
    expect(sniff(WEBM, 'a.webm').kind).toBe('video');
    expect(sniff(Buffer.from('%PDF-1.7 ...'), 'a.pdf').kind).toBe('pdf');
    expect(sniff(Buffer.from('<svg onload=alert(1)>'), 'a.svg')).toBeNull();
    expect(sniff(Buffer.from('<html><script>'), 'a.png')).toBeNull();
    expect(sniff(Buffer.from('MZ\x90\x00 exe'), 'photo.png')).toBeNull();
  });
  test('each upload purpose has role and type rules', () => {
    expect(POLICIES.avatar.kinds).toEqual(['image']);
    expect(POLICIES.submission.roles).toEqual(['student']);
    expect(POLICIES.lesson.roles).not.toContain('student');
  });
});

describe('upload API', () => {
  let mongod, app;
  const login = async (email) => { const a = request.agent(app); await a.post('/api/auth/login').send({ email, password: 'Passw0rd!' }); return a; };
  beforeAll(async () => {
    mongod = await MongoMemoryServer.create(); await mongoose.connect(mongod.getUri()); app = createApp();
    const hash = await bcrypt.hash('Passw0rd!', 4);
    await User.create({ username: 'stu', email: 'stu@t.dev', firstName: 'S', lastName: 'T', role: 'student', passwordHash: hash });
    await User.create({ username: 'ins', email: 'ins@t.dev', firstName: 'I', lastName: 'T', role: 'instructor', passwordHash: hash });
  });
  afterAll(async () => { await mongoose.disconnect(); await mongod.stop(); fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true }); });

  test('anonymous users cannot upload', async () => {
    expect((await request(app).post('/api/uploads?purpose=avatar').set(H).attach('file', PNG, 'a.png')).status).toBe(401);
  });
  test('a real PNG is stored and served back with nosniff', async () => {
    const s = await login('stu@t.dev');
    const r = await s.post('/api/uploads?purpose=avatar').set(H).attach('file', PNG, 'me.png');
    expect(r.status).toBe(201);
    expect(r.body.data.url).toMatch(/^\/uploads\/avatar\/[0-9a-f]{32}\.png$/);
    const g = await request(app).get(r.body.data.url);
    expect(g.status).toBe(200); expect(g.headers['x-content-type-options']).toBe('nosniff');
  });
  test('a script renamed to .png is rejected', async () => {
    const s = await login('stu@t.dev');
    expect((await s.post('/api/uploads?purpose=avatar').set(H).attach('file', Buffer.from('<script>alert(1)</script>'), 'x.png')).status).toBe(400);
  });
  test('students cannot upload lesson videos; instructors can', async () => {
    const s = await login('stu@t.dev'); const i = await login('ins@t.dev');
    expect((await s.post('/api/uploads?purpose=lesson').set(H).attach('file', WEBM, 'v.webm')).status).toBe(403);
    expect((await i.post('/api/uploads?purpose=lesson').set(H).attach('file', WEBM, 'v.webm')).status).toBe(201);
  });
  test('path traversal in /uploads is not possible', async () => {
    expect([403, 404]).toContain((await request(app).get('/uploads/..%2f..%2fpackage.json')).status);
  });
  test('recording chunks must arrive in order and start with a WebM header', async () => {
    const i = await login('ins@t.dev');
    const c = await i.post('/api/courses').set(H).send({ name: 'Live course' });
    const cid = c.body.data.course._id;
    const when = new Date(Date.now() + 3600e3).toISOString();
    const l = await i.post(`/api/courses/${cid}/live`).set(H).send({ title: 'Class 1', scheduledAt: when });
    const lid = l.body.data.liveSession._id;
    const url = `/api/courses/${cid}/live/${lid}/recording/chunk`;
    const post = (seq, body) => i.post(`${url}?seq=${seq}`).set(H).set('Content-Type', 'application/octet-stream').send(body);
    expect((await post(0, Buffer.from('not webm data at all'))).status).toBe(400);
    expect((await post(0, WEBM)).status).toBe(200);
    expect((await post(2, WEBM)).status).toBe(409);
    expect((await post(1, WEBM)).status).toBe(200);
    expect((await post(1, WEBM)).body.data.duplicate).toBe(true);
    const status = await i.get(`/api/courses/${cid}/live/${lid}/recording`).set(H);
    expect(status.body.data.recording.bytes).toBe(WEBM.length * 2);
  });

  test('issues Vercel Blob client upload tokens via auth.authenticate and enforces purpose policies', async () => {
    const body = (purpose) => ({
      type: 'blob.generate-client-token',
      payload: { pathname: `${purpose}/1234-avatar.png`, clientPayload: JSON.stringify({ purpose }), multipart: false },
    });

    expect((await request(app).post('/api/uploads/blob-token').set(H).send(body('avatar'))).status).toBe(401);

    const s = await login('stu@t.dev');
    expect((await s.post('/api/uploads/blob-token').set(H).send(body('avatar'))).status).toBe(400);

    const prev = process.env.BLOB_READ_WRITE_TOKEN;
    process.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_TestStore01_0123456789abcdef';
    try {
      const okRes = await s.post('/api/uploads/blob-token').set(H).send(body('avatar'));
      expect(okRes.status).toBe(200);
      expect(okRes.body.clientToken).toMatch(/^vercel_blob_client_TestStore01_/);

      const forbidden = await s.post('/api/uploads/blob-token').set(H).send(body('lesson'));
      expect(forbidden.status).toBe(403);
    } finally {
      if (prev === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
      else process.env.BLOB_READ_WRITE_TOKEN = prev;
    }
  });
});
