const router = require('express').Router();
const Joi = require('joi');
const config = require('../../config/env');
const Course = require('../../models/Course');
const Enrollment = require('../../models/Enrollment');
const auth = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const audit = require('../../services/audit.service');
const { notify } = require('../../services/notification.service');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');

let stripe;
const getStripe = () => {
  if (!config.stripeKey) throw new ApiError(503, 'Payments are not configured on this server');
  // eslint-disable-next-line global-require
  return (stripe ||= require('stripe')(config.stripeKey));
};

router.post('/checkout/:courseId', auth.student, asyncHandler(async (req, res) => {
  const course = await Course.findById(req.params.courseId);
  if (!course || course.status !== 'published') throw ApiError.notFound('Course not found');
  if (course.isFree) throw ApiError.badRequest('This course is free. Use the enroll button.');
  if (await Enrollment.exists({ course: course._id, student: req.user._id })) throw ApiError.conflict('You are already enrolled');
  const origin = config.clientOrigins[0];
  const session = await getStripe().checkout.sessions.create({
    mode: 'payment',
    customer_email: req.user.email,
    line_items: [{ quantity: 1, price_data: { currency: 'inr', unit_amount: Math.round(course.price * 100), product_data: { name: course.name } } }],
    metadata: { courseId: String(course._id), studentId: String(req.user._id) },
    success_url: `${origin}/courses/${course._id}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/courses/${course._id}?cancelled=1`,
  });
  res.json({ status: true, data: { url: session.url } });
}));

// Server-side verification: the enrollment is created only if Stripe confirms payment for THIS user and course.
router.post('/confirm', auth.student, validate(Joi.object({ sessionId: Joi.string().max(200).required() })), asyncHandler(async (req, res) => {
  const session = await getStripe().checkout.sessions.retrieve(req.body.sessionId);
  const { courseId, studentId } = session.metadata || {};
  if (session.payment_status !== 'paid') throw ApiError.badRequest('Payment not completed');
  if (studentId !== String(req.user._id)) throw ApiError.forbidden('This payment belongs to another account');
  if (await Enrollment.exists({ paymentId: session.id, student: { $ne: req.user._id } })) throw ApiError.forbidden('Payment already used');

  const course = await Course.findById(courseId);
  if (!course) throw ApiError.notFound('Course not found');
  const result = await Enrollment.updateOne(
    { course: course._id, student: req.user._id },
    { $setOnInsert: { course: course._id, student: req.user._id, paymentId: session.id } },
    { upsert: true }
  );
  if (result.upsertedCount) {
    await Course.updateOne({ _id: course._id }, { $inc: { enrollmentCount: 1 } });
    notify(course.instructor, { type: 'enrollment', title: 'New paid enrollment', body: `${req.user.fullName} · ${course.name}` });
    audit.record(req, 'payment.enroll', 'Course', course._id, { amount: course.price });
  }
  res.json({ status: true, data: { courseId: course._id } });
}));

module.exports = router;
