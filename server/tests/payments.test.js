require('./setup');
const crypto = require('crypto');
const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const { MongoMemoryServer } = require('mongodb-memory-server');

const TEST_KEY_ID = 'rzp_test_edustack_123';
const TEST_KEY_SECRET = 'rzp_secret_edustack_456';
const TEST_WEBHOOK_SECRET = 'rzp_webhook_secret_789';

process.env.RAZORPAY_KEY_ID = TEST_KEY_ID;
process.env.RAZORPAY_KEY_SECRET = TEST_KEY_SECRET;
process.env.RAZORPAY_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;

jest.mock('axios', () => jest.fn());
const axios = require('axios');
const config = require('../src/config/env');
const { createApp } = require('../src/app');
const User = require('../src/models/User');
const Course = require('../src/models/Course');
const Enrollment = require('../src/models/Enrollment');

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
afterEach(() => {
  axios.mockReset();
  config.razorpay.keyId = TEST_KEY_ID;
  config.razorpay.keySecret = TEST_KEY_SECRET;
  config.razorpay.webhookSecret = TEST_WEBHOOK_SECRET;
});

async function makeUser(role, email) {
  return User.create({
    username: email.split('@')[0],
    email,
    firstName: 'Test',
    lastName: role,
    role,
    passwordHash: await bcrypt.hash('Passw0rd!', 4),
  });
}

async function login(email) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email, password: 'Passw0rd!' });
  expect(res.status).toBe(200);
  return agent;
}

function signPayment(orderId, paymentId, secret = TEST_KEY_SECRET) {
  return crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
}

describe('Razorpay & demo fallback payments', () => {
  test('serves signed demo checkout and confirms enrollment when Razorpay keys are not set', async () => {
    const inst = await makeUser('instructor', 'demo-inst@test.dev');
    const student = await makeUser('student', 'demo-stu@test.dev');
    const other = await makeUser('student', 'demo-other@test.dev');
    const course = await Course.create({
      name: 'React & Next.js Pro',
      instructor: inst._id,
      status: 'published',
      isFree: false,
      price: 799,
    });

    config.razorpay.keyId = '';
    config.razorpay.keySecret = '';

    const st = await login('demo-stu@test.dev');
    const ot = await login('demo-other@test.dev');

    const checkout = await st.post(`/api/payments/checkout/${course._id}`).set(H);
    expect(checkout.status).toBe(200);
    expect(checkout.body.data).toMatchObject({
      provider: 'demo',
      courseId: String(course._id),
      amount: 79900,
      currency: 'INR',
    });
    expect(checkout.body.data.demoToken).toHaveLength(64);

    // Tampered token or wrong user cannot confirm the demo order.
    const tampered = await st.post('/api/payments/confirm').set(H).send({
      provider: 'demo',
      orderId: checkout.body.data.orderId,
      courseId: String(course._id),
      demoToken: 'f'.repeat(64),
      method: 'upi',
    });
    expect(tampered.status).toBe(400);

    const wrongUser = await ot.post('/api/payments/confirm').set(H).send({
      provider: 'demo',
      orderId: checkout.body.data.orderId,
      courseId: String(course._id),
      demoToken: checkout.body.data.demoToken,
      method: 'upi',
    });
    expect(wrongUser.status).toBe(400);

    // Valid student demo payment succeeds and unlocks enrollment.
    const okConfirm = await st.post('/api/payments/confirm').set(H).send({
      provider: 'demo',
      orderId: checkout.body.data.orderId,
      courseId: String(course._id),
      demoToken: checkout.body.data.demoToken,
      method: 'upi',
    });
    expect(okConfirm.status).toBe(200);
    const enr = await Enrollment.findOne({ course: course._id, student: student._id });
    expect(enr).toBeTruthy();
    expect(enr.paymentId).toMatch(/^pay_demo_/);
  });

  test('creates an INR Razorpay order, verifies signature, and rejects demo bypass when keys exist', async () => {
    const inst = await makeUser('instructor', 'pay-inst@test.dev');
    const student = await makeUser('student', 'pay-stu@test.dev');
    const other = await makeUser('student', 'pay-other@test.dev');
    const course = await Course.create({
      name: 'Complete System Design',
      instructor: inst._id,
      status: 'published',
      isFree: false,
      price: 499,
    });

    const st = await login('pay-stu@test.dev');
    const ot = await login('pay-other@test.dev');

    axios.mockResolvedValueOnce({
      data: { id: 'order_test_001', amount: 49900, currency: 'INR' },
    });

    const checkout = await st.post(`/api/payments/checkout/${course._id}`).set(H);
    expect(checkout.status).toBe(200);
    expect(checkout.body.data).toMatchObject({
      provider: 'razorpay',
      keyId: TEST_KEY_ID,
      orderId: 'order_test_001',
      amount: 49900,
      currency: 'INR',
      courseName: 'Complete System Design',
    });

    // Demo payload is rejected when live/test Razorpay credentials are configured.
    const demoBypass = await st.post('/api/payments/confirm').set(H).send({
      provider: 'demo',
      orderId: 'order_demo_1',
      courseId: String(course._id),
      demoToken: 'a'.repeat(64),
      method: 'upi',
    });
    expect(demoBypass.status).toBe(400);

    // Bad HMAC signature is rejected without calling Razorpay.
    const badSig = await st.post('/api/payments/confirm').set(H).send({
      razorpay_order_id: 'order_test_001',
      razorpay_payment_id: 'pay_test_001',
      razorpay_signature: '0'.repeat(64),
    });
    expect(badSig.status).toBe(400);

    // Other user cannot claim the order.
    axios
      .mockResolvedValueOnce({ data: { id: 'order_test_001', notes: { courseId: String(course._id), studentId: String(student._id) } } })
      .mockResolvedValueOnce({ data: { id: 'pay_test_001', order_id: 'order_test_001', status: 'captured', amount: 49900 } });
    const stolen = await ot.post('/api/payments/confirm').set(H).send({
      razorpay_order_id: 'order_test_001',
      razorpay_payment_id: 'pay_test_001',
      razorpay_signature: signPayment('order_test_001', 'pay_test_001'),
    });
    expect(stolen.status).toBe(403);

    // Valid owner confirm succeeds and creates idempotent enrollment.
    axios
      .mockResolvedValueOnce({ data: { id: 'order_test_001', notes: { courseId: String(course._id), studentId: String(student._id) } } })
      .mockResolvedValueOnce({ data: { id: 'pay_test_001', order_id: 'order_test_001', status: 'captured', amount: 49900 } });
    const confirm = await st.post('/api/payments/confirm').set(H).send({
      razorpay_order_id: 'order_test_001',
      razorpay_payment_id: 'pay_test_001',
      razorpay_signature: signPayment('order_test_001', 'pay_test_001'),
    });
    expect(confirm.status).toBe(200);
    expect(confirm.body.data.courseId).toBe(String(course._id));

    const enr = await Enrollment.findOne({ course: course._id, student: student._id });
    expect(enr).toBeTruthy();
    expect(enr.paymentId).toBe('pay_test_001');
    const updated = await Course.findById(course._id);
    expect(updated.enrollmentCount).toBe(1);

    // Re-checkout on same enrolled course returns 409.
    const dup = await st.post(`/api/payments/checkout/${course._id}`).set(H);
    expect(dup.status).toBe(409);

    // Replay of paymentId by another user is blocked even if order notes matched.
    axios
      .mockResolvedValueOnce({ data: { id: 'order_test_002', notes: { courseId: String(course._id), studentId: String(other._id) } } })
      .mockResolvedValueOnce({ data: { id: 'pay_test_001', order_id: 'order_test_002', status: 'captured', amount: 49900 } });
    const replay = await ot.post('/api/payments/confirm').set(H).send({
      razorpay_order_id: 'order_test_002',
      razorpay_payment_id: 'pay_test_001',
      razorpay_signature: signPayment('order_test_002', 'pay_test_001'),
    });
    expect(replay.status).toBe(403);
  });

  test('verifies Razorpay webhook signature and grants enrollment on payment.captured', async () => {
    const inst = await makeUser('instructor', 'wh-inst@test.dev');
    const student = await makeUser('student', 'wh-stu@test.dev');
    const course = await Course.create({
      name: 'Node Mastery',
      instructor: inst._id,
      status: 'published',
      isFree: false,
      price: 299,
    });

    const payload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_wh_001',
            order_id: 'order_wh_001',
            amount: 29900,
            status: 'captured',
            notes: { courseId: String(course._id), studentId: String(student._id) },
          },
        },
      },
    });
    const whSig = crypto.createHmac('sha256', TEST_WEBHOOK_SECRET).update(payload).digest('hex');

    const bad = await request(app)
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'bad-sig')
      .send(payload);
    expect(bad.status).toBe(400);

    const okRes = await request(app)
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', whSig)
      .send(payload);
    expect(okRes.status).toBe(200);

    const enr = await Enrollment.findOne({ course: course._id, student: student._id });
    expect(enr).toBeTruthy();
    expect(enr.paymentId).toBe('pay_wh_001');
  });
});
