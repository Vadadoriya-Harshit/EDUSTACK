require('./setup');
const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const { MongoMemoryServer } = require('mongodb-memory-server');

jest.mock('../src/services/ai.service', () => ({
  isConfigured: () => true,
  generateJson: jest.fn().mockResolvedValue({
    title: 'Practice',
    questions: [
      { question: 'What is closures in JS?', options: ['A', 'B', 'C', 'D'], correctIndex: 0, explanation: 'Lexical scope.' },
    ],
    cards: [{ front: 'Closure', back: 'Function + lexical environment' }],
  }),
  generateText: jest.fn().mockResolvedValue('Summary text'),
  streamChat: jest.fn(),
  transcribeFile: jest.fn(),
}));

const { createApp } = require('../src/app');
const User = require('../src/models/User');
const Course = require('../src/models/Course');
const Enrollment = require('../src/models/Enrollment');
const rag = require('../src/services/rag.service');

let mongod, app;
const H = { 'X-Requested-With': 'edustack' };

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  app = createApp();
}, 120000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

describe('MongoDB Course & AI projections', () => {
  test('POST /api/ai/practice, flashcards, rag.retrieve, and course listing execute without path collisions', async () => {
    const hash = await bcrypt.hash('Passw0rd!', 4);
    const inst = await User.create({ username: 'inst01', email: 'inst01@t.dev', firstName: 'I', lastName: 'One', role: 'instructor', passwordHash: hash });
    const stu = await User.create({ username: 'stud01', email: 'stud01@t.dev', firstName: 'S', lastName: 'One', role: 'student', passwordHash: hash });

    const course = await Course.create({
      name: 'JavaScript Deep Dive',
      instructor: inst._id,
      status: 'published',
      syllabus: 'Closures, promises, event loop.',
      sessions: [{ name: 'Lesson 1: Closures', url: '/uploads/lesson/demo.mp4', transcript: 'A closure captures lexical scope.' }],
    });
    const sessionId = course.sessions[0]._id;
    await Enrollment.create({ course: course._id, student: stu._id, completedSessions: [sessionId] });

    const agent = request.agent(app);
    const login = await agent.post('/api/auth/login').send({ email: 'stud01@t.dev', password: 'Passw0rd!' });
    expect(login.status).toBe(200);

    // Regression check for Location31249: Path collision at sessions.transcript
    const practice = await agent.post('/api/ai/practice').set(H).send({ courseId: String(course._id) });
    expect(practice.status).toBe(200);
    expect(practice.body.data.questions).toHaveLength(1);

    const cards = await agent.post(`/api/ai/courses/${course._id}/flashcards`).set(H).send({ lessonId: String(sessionId), count: 3 });
    expect(cards.status).toBe(200);
    expect(cards.body.data.cards).toHaveLength(1);

    const summary = await agent.post(`/api/ai/courses/${course._id}/summary`).set(H).send({ lessonId: String(sessionId) });
    expect(summary.status).toBe(200);

    const ragPassages = await rag.retrieve(course._id, 'closure lexical scope', 3);
    expect(ragPassages.length).toBeGreaterThan(0);

    const listRes = await agent.get('/api/courses').set(H);
    expect(listRes.status).toBe(200);
  });
});
