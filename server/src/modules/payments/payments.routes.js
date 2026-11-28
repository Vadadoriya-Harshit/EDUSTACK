const crypto = require('crypto');
const axios = require('axios');
const router = require('express').Router();
const Joi = require('joi');
const mongoose = require('mongoose');
const config = require('../../config/env');
const Course = require('../../models/Course');
const Enrollment = require('../../models/Enrollment');
const User = require('../../models/User');
const auth = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const audit = require('../../services/audit.service');
const { notify } = require('../../services/notification.service');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');

const RZP_API = 'https://api.razorpay.com/v1';

const hasRazorpayCreds = () => Boolean(config.razorpay.keyId && config.razorpay.keySecret);

function getRazorpayCreds() {
  const { keyId, keySecret } = config.razorpay;
  if (!keyId || !keySecret) {
    throw new ApiError(503, 'Razorpay payments are not configured on this server');
  }
  return {
    keyId,
    keySecret,
    authHeader: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
  };
}

async function razorpayRequest(method, endpoint, data) {
  const { authHeader } = getRazorpayCreds();
  try {
    const res = await axios({
      method,
      url: `${RZP_API}${endpoint}`,
      data,
      headers: { Authorization: authHeader },
      timeout: 10000,
    });
    return res.data;
  } catch (err) {
    const desc = err.response?.data?.error?.description;
    throw new ApiError(502, desc || 'Unable to communicate with Razorpay');
  }
}

function signHmacSha256(payload, secret) {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

function verifyHmacSha256(payload, secret, signature) {
  if (!secret || !signature) return false;
  const expected = signHmacSha256(payload, secret);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(String(signature).trim().toLowerCase(), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function grantPaidEnrollment({ course, studentId, studentLabel, paymentId, provider, req }) {
  const result = await Enrollment.updateOne(
    { course: course._id, student: studentId },
    { $setOnInsert: { course: course._id, student: studentId, paymentId } },
    { upsert: true }
  );
  if (result.upsertedCount) {
    await Course.updateOne({ _id: course._id }, { $inc: { enrollmentCount: 1 } });
    notify(course.instructor, {
      type: 'enrollment',
      title: 'New paid enrollment',
      body: `${studentLabel || 'A learner'} · ${course.name}`,
      link: `/instructor/courses/${course._id}`,
    });
    audit.record(req, 'payment.enroll', 'Course', course._id, {
      amount: course.price,
      provider,
      paymentId,
    });
  }
}

router.post('/checkout/:courseId', auth.student, asyncHandler(async (req, res) => {
  const course = await Course.findById(req.params.courseId);
  if (!course || course.status !== 'published') throw ApiError.notFound('Course not found');
  if (course.isFree) throw ApiError.badRequest('This course is free. Use the enroll button.');
  if (await Enrollment.exists({ course: course._id, student: req.user._id })) {
    throw ApiError.conflict('You are already enrolled');
  }

  const amountPaise = Math.round(Number(course.price || 0) * 100);
  if (!Number.isFinite(amountPaise) || amountPaise < 100) {
    throw ApiError.badRequest('Paid course price must be at least ₹1');
  }

  const prefill = { name: req.user.fullName, email: req.user.email };

  // When Razorpay API keys are not set (e.g. KYC pending), serve a HMAC-signed Razorpay-style Demo Checkout order.
  if (!hasRazorpayCreds()) {
    const orderId = `order_demo_${crypto.randomBytes(6).toString('hex')}`;
    const demoToken = signHmacSha256(`${orderId}|${course._id}|${req.user._id}|${amountPaise}`, config.jwt.secret);
    return res.json({
      status: true,
      data: {
        provider: 'demo',
        keyId: 'rzp_demo_sandbox',
        orderId,
        courseId: String(course._id),
        amount: amountPaise,
        currency: 'INR',
        courseName: course.name,
        demoToken,
        prefill,
      },
    });
  }

  const { keyId } = getRazorpayCreds();
  const receipt = `edu_${String(course._id).slice(-10)}_${Date.now().toString(36)}`.slice(0, 40);
  const order = await razorpayRequest('post', '/orders', {
    amount: amountPaise,
    currency: 'INR',
    receipt,
    notes: {
      courseId: String(course._id),
      studentId: String(req.user._id),
      courseName: String(course.name).slice(0, 120),
    },
  });

  res.json({
    status: true,
    data: {
      provider: 'razorpay',
      keyId,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency || 'INR',
      courseName: course.name,
      prefill,
    },
  });
}));

const confirmSchema = Joi.alternatives().try(
  Joi.object({
    provider: Joi.string().valid('razorpay').optional(),
    razorpay_order_id: Joi.string().max(120).required(),
    razorpay_payment_id: Joi.string().max(120).required(),
    razorpay_signature: Joi.string().max(256).required(),
  }),
  Joi.object({
    provider: Joi.string().valid('demo').required(),
    orderId: Joi.string().max(120).required(),
    courseId: Joi.string().max(64).required(),
    demoToken: Joi.string().max(256).required(),
    method: Joi.string().valid('upi', 'card', 'netbanking').default('upi'),
  })
);

// Server-side verification: checks Razorpay API + HMAC signature (or signed demo checkout token when keys are absent).
router.post('/confirm', auth.student, validate(confirmSchema), asyncHandler(async (req, res) => {
  if (req.body.provider === 'demo') {
    if (hasRazorpayCreds()) {
      throw ApiError.badRequest('Live Razorpay payment verification is required');
    }
    const { orderId, courseId, demoToken } = req.body;
    if (!mongoose.isValidObjectId(courseId)) throw ApiError.notFound('Course not found');
    const course = await Course.findById(courseId);
    if (!course || course.status !== 'published') throw ApiError.notFound('Course not found');

    const expectedPaise = Math.round(Number(course.price || 0) * 100);
    const sigPayload = `${orderId}|${course._id}|${req.user._id}|${expectedPaise}`;
    if (!verifyHmacSha256(sigPayload, config.jwt.secret, demoToken)) {
      throw ApiError.badRequest('Demo payment verification failed');
    }

    const paymentId = `pay_demo_${crypto.randomBytes(6).toString('hex')}`;
    await grantPaidEnrollment({
      course,
      studentId: req.user._id,
      studentLabel: req.user.fullName,
      paymentId,
      provider: 'demo',
      req,
    });
    return res.json({ status: true, data: { courseId: course._id, paymentId } });
  }

  const { keySecret } = getRazorpayCreds();
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig } = req.body;

  if (!verifyHmacSha256(`${orderId}|${paymentId}`, keySecret, sig)) {
    throw ApiError.badRequest('Payment signature verification failed');
  }

  const [order, payment] = await Promise.all([
    razorpayRequest('get', `/orders/${encodeURIComponent(orderId)}`),
    razorpayRequest('get', `/payments/${encodeURIComponent(paymentId)}`),
  ]);

  const { courseId, studentId } = order.notes || {};
  if (String(studentId || '') !== String(req.user._id)) {
    throw ApiError.forbidden('This payment belongs to another account');
  }
  if (!mongoose.isValidObjectId(courseId)) throw ApiError.notFound('Course not found');

  const course = await Course.findById(courseId);
  if (!course) throw ApiError.notFound('Course not found');

  const expectedPaise = Math.round(Number(course.price || 0) * 100);
  if (payment.order_id !== orderId || !['captured', 'authorized'].includes(payment.status)) {
    throw ApiError.badRequest('Payment has not been completed');
  }
  if (Number(payment.amount || 0) < expectedPaise) {
    throw ApiError.badRequest('Paid amount does not match course price');
  }
  if (await Enrollment.exists({ paymentId, student: { $ne: req.user._id } })) {
    throw ApiError.forbidden('Payment already used');
  }

  await grantPaidEnrollment({
    course,
    studentId: req.user._id,
    studentLabel: req.user.fullName,
    paymentId,
    provider: 'razorpay',
    req,
  });

  res.json({ status: true, data: { courseId: course._id } });
}));

// Asynchronous webhook fallback in case the user closes the browser before checkout callback completes.
router.post('/webhook', asyncHandler(async (req, res) => {
  const secret = config.razorpay.webhookSecret;
  if (!secret) throw new ApiError(503, 'Razorpay webhook is not configured');

  const sig = req.get('x-razorpay-signature');
  const raw = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
  if (!verifyHmacSha256(raw, secret, sig)) {
    throw ApiError.badRequest('Invalid Razorpay webhook signature');
  }

  const event = req.body?.event;
  if (event === 'payment.captured' || event === 'order.paid') {
    const payment = req.body?.payload?.payment?.entity;
    const order = req.body?.payload?.order?.entity;
    const notes = payment?.notes || order?.notes || {};
    const { courseId, studentId } = notes;
    const paymentId = payment?.id;

    if (paymentId && mongoose.isValidObjectId(courseId) && mongoose.isValidObjectId(studentId)) {
      const course = await Course.findById(courseId);
      const expectedPaise = course ? Math.round(Number(course.price || 0) * 100) : 0;
      const usedByOther = await Enrollment.exists({ paymentId, student: { $ne: studentId } });
      if (course && Number(payment.amount || 0) >= expectedPaise && !usedByOther) {
        const student = await User.findById(studentId).select('firstName lastName');
        await grantPaidEnrollment({
          course,
          studentId,
          studentLabel: student ? student.fullName : 'A learner',
          paymentId,
          provider: 'razorpay-webhook',
          req,
        });
      }
    }
  }

  res.json({ status: true });
}));

module.exports = router;
module.exports.verifyHmacSha256 = verifyHmacSha256;
