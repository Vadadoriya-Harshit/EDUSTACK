// Assignments, live classes, attendance, certificates and roster exports. Mounted under /api/courses.
const router = require('express').Router();
const Joi = require('joi');
const crypto = require('crypto');
const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const ExcelJS = require('exceljs');
const config = require('../../config/env');
const Course = require('../../models/Course');
const Enrollment = require('../../models/Enrollment');
const QuizAttempt = require('../../models/QuizAttempt');
const Submission = require('../../models/Submission');
const Certificate = require('../../models/Certificate');
const User = require('../../models/User');
const auth = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const svc = require('../courses/courses.service');
const audit = require('../../services/audit.service');
const gamification = require('../../services/gamification.service');
const { notify, notifyMany } = require('../../services/notification.service');
const storage = require('../../services/storage.service');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');

const stored = (folder) => (v, h) => (storage.isValidUrl(v, folder) ? v : h.error('any.invalid'));
const id = Joi.string().hex().length(24);
const params = (...n) => validate(Joi.object(Object.fromEntries(n.map((k) => [k, id.required()]))).unknown(true), 'params');
const ok = (res, data) => res.json({ status: true, data });

/* ---------------- assignments ---------------- */
router.post('/:id/assignments', params('id'), auth.instructor,
  validate(Joi.object({ title: Joi.string().trim().min(2).max(140).required(), description: Joi.string().allow('').max(4000), dueDate: Joi.date().iso(), maxPoints: Joi.number().min(1).max(1000), attachments: Joi.array().max(10).items(Joi.object({ name: Joi.string().max(120), url: Joi.string().max(500).custom(stored('attachment')).required(), size: Joi.number(), mime: Joi.string().max(100) })) })),
  asyncHandler(async (req, res) => {
    const course = await svc.getManagedCourse(req);
    course.assignments.push(req.body);
    await course.save();
    const a = course.assignments[course.assignments.length - 1];
    const enrolled = await Enrollment.find({ course: course._id, status: { $ne: 'blocked' } }).distinct('student');
    notifyMany(enrolled, { type: 'assignment', title: 'New assignment', body: `${a.title} · ${course.name}`, link: `/courses/${course._id}` });
    ok(res, { assignment: a });
  }));

router.delete('/:id/assignments/:aid', params('id', 'aid'), auth.instructor, asyncHandler(async (req, res) => {
  const course = await svc.getManagedCourse(req);
  const a = course.assignments.id(req.params.aid);
  if (!a) throw ApiError.notFound('Assignment not found');
  a.deleteOne();
  await course.save();
  await Submission.deleteMany({ course: course._id, assignmentId: req.params.aid });
  res.json({ status: true, message: 'Assignment removed' });
}));

router.post('/:id/assignments/:aid/submit', params('id', 'aid'), auth.student,
  validate(Joi.object({ fileUrl: Joi.string().max(500).custom(stored('submission')).required().messages({ 'any.invalid': 'Upload your work as a file' }), fileName: Joi.string().max(120), fileSize: Joi.number(), note: Joi.string().allow('').max(1000) })),
  asyncHandler(async (req, res) => {
    const course = await svc.getCourseOr404(req.params.id);
    await svc.requireEnrollment(course._id, req.user._id);
    const a = course.assignments.id(req.params.aid);
    if (!a) throw ApiError.notFound('Assignment not found');
    if (a.dueDate && a.dueDate < new Date()) throw ApiError.badRequest('The deadline for this assignment has passed');
    const sub = await Submission.findOneAndUpdate(
      { course: course._id, assignmentId: a._id, student: req.user._id },
      { $set: { fileUrl: req.body.fileUrl, fileName: req.body.fileName, fileSize: req.body.fileSize, note: req.body.note, status: 'submitted' }, $unset: { points: '', feedback: '', gradedAt: '' } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    notify(course.instructor, { type: 'assignment', title: 'New submission', body: `${req.user.fullName} · ${a.title}`, link: `/instructor/courses/${course._id}` });
    ok(res, { submission: sub });
  }));

router.get('/:id/assignments/:aid/submissions', params('id', 'aid'), auth.anyUser, asyncHandler(async (req, res) => {
  const course = await svc.getCourseOr404(req.params.id);
  const f = { course: course._id, assignmentId: req.params.aid };
  if (!svc.canManage(req.user, course)) f.student = req.user._id;
  ok(res, { submissions: await Submission.find(f).populate('student', 'firstName lastName email').sort('-updatedAt').lean() });
}));

router.patch('/:id/submissions/:sid/grade', params('id', 'sid'), auth.instructor,
  validate(Joi.object({ points: Joi.number().min(0).required(), feedback: Joi.string().allow('').max(2000) })),
  asyncHandler(async (req, res) => {
    const course = await svc.getManagedCourse(req);
    const sub = await Submission.findOne({ _id: req.params.sid, course: course._id });
    if (!sub) throw ApiError.notFound('Submission not found');
    const a = course.assignments.id(sub.assignmentId);
    if (a && req.body.points > a.maxPoints) throw ApiError.badRequest(`Maximum is ${a.maxPoints} points`);
    const wasGraded = sub.status === 'graded';
    Object.assign(sub, { points: req.body.points, feedback: req.body.feedback, gradedAt: new Date(), status: 'graded' });
    await sub.save();
    if (a && !wasGraded) gamification.award(sub.student, 'assignment', { ratio: sub.points / a.maxPoints });
    notify(sub.student, { type: 'assignment', title: 'Assignment graded', body: `${a?.title}: ${sub.points}/${a?.maxPoints}`, link: `/courses/${course._id}` });
    ok(res, { submission: sub });
  }));

/* ---------------- live classes & attendance ---------------- */
router.post('/:id/live', params('id'), auth.instructor,
  validate(Joi.object({ title: Joi.string().trim().min(2).max(140).required(), scheduledAt: Joi.date().iso().greater('now').required() })),
  asyncHandler(async (req, res) => {
    const course = await svc.getManagedCourse(req);
    course.liveSessions.push(req.body);
    await course.save();
    const live = course.liveSessions[course.liveSessions.length - 1];
    const enrolled = await Enrollment.find({ course: course._id, status: { $ne: 'blocked' } }).distinct('student');
    notifyMany(enrolled, { type: 'live', title: 'Live class scheduled', body: `${live.title} · ${new Date(live.scheduledAt).toLocaleString()}`, link: `/courses/${course._id}` });
    ok(res, { liveSession: live });
  }));

const liveAction = (status) => asyncHandler(async (req, res) => {
  const course = await svc.getManagedCourse(req);
  const live = course.liveSessions.id(req.params.liveId);
  if (!live) throw ApiError.notFound('Live session not found');
  live.status = status;
  if (status === 'live') live.startedAt = new Date();
  if (status === 'ended') { live.endedAt = new Date(); await require('../../services/liveRooms').endByRest(live.roomId); }
  await course.save();
  if (status === 'live') {
    const enrolled = await Enrollment.find({ course: course._id, status: { $ne: 'blocked' } }).distinct('student');
    notifyMany(enrolled, { type: 'live', title: 'Class is live now', body: `${live.title} · ${course.name}`, link: `/live/${live.roomId}` });
  }
  ok(res, { liveSession: live });
});
router.patch('/:id/live/:liveId/start', params('id', 'liveId'), auth.instructor, liveAction('live'));
router.patch('/:id/live/:liveId/end', params('id', 'liveId'), auth.instructor, liveAction('ended'));
router.delete('/:id/live/:liveId', params('id', 'liveId'), auth.instructor, asyncHandler(async (req, res) => {
  const course = await svc.getManagedCourse(req);
  const live = course.liveSessions.id(req.params.liveId);
  if (!live) throw ApiError.notFound('Live session not found');
  live.deleteOne();
  await course.save();
  res.json({ status: true, message: 'Live session deleted' });
}));

// Students joining a running class are marked present automatically.
router.post('/:id/live/:liveId/join', params('id', 'liveId'), auth.anyUser, asyncHandler(async (req, res) => {
  const course = await svc.getCourseOr404(req.params.id);
  const live = course.liveSessions.id(req.params.liveId);
  if (!live) throw ApiError.notFound('Live session not found');
  if (live.status !== 'live') throw ApiError.badRequest('This class has not started yet');
  if (req.user.role === 'student') {
    const e = await svc.requireEnrollment(course._id, req.user._id);
    if (!e.attendance.some((a) => svc.same(a.liveSessionId, live._id))) {
      e.attendance.push({ liveSessionId: live._id, present: true });
      e.lastActivityAt = new Date();
      await e.save();
    }
  } else if (!svc.canManage(req.user, course)) throw ApiError.forbidden();
  ok(res, { roomId: live.roomId, title: live.title, courseId: course._id });
}));

router.get('/:id/attendance', params('id'), auth.instructor, asyncHandler(async (req, res) => {
  const course = await svc.getManagedCourse(req);
  const enrollments = await Enrollment.find({ course: course._id }).populate('student', 'firstName lastName email').lean();
  const held = course.liveSessions.filter((l) => l.status === 'ended' || l.status === 'live');
  const rows = enrollments.map((e) => {
    const present = held.filter((l) => e.attendance.some((a) => svc.same(a.liveSessionId, l._id) && a.present)).length;
    return { student: e.student, present, held: held.length, percent: held.length ? Math.round((present / held.length) * 100) : null };
  });
  ok(res, { sessions: held.map((l) => ({ _id: l._id, title: l.title, startedAt: l.startedAt })), rows });
}));

/* ---------------- certificates ---------------- */
async function drawCertificate(res, cert) {
  const verifyUrl = `${config.clientOrigins[0]}/verify/${cert.certificateId}`;
  const qr = await QRCode.toBuffer(verifyUrl, { margin: 1, width: 220 });
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 0 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="EduStack-Certificate-${cert.certificateId}.pdf"`);
  doc.pipe(res);
  const W = doc.page.width, H = doc.page.height;
  doc.rect(0, 0, W, H).fill('#0f1022');
  doc.rect(18, 18, W - 36, H - 36).lineWidth(1.5).stroke('#6366f1');
  doc.rect(28, 28, W - 56, H - 56).lineWidth(0.5).stroke('#8b5cf6');
  doc.fillColor('#a5b4fc').font('Helvetica-Bold').fontSize(14).text('EDUSTACK', 0, 62, { align: 'center', characterSpacing: 6 });
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(40).text('Certificate of Completion', 0, 96, { align: 'center' });
  doc.fillColor('#94a3b8').font('Helvetica').fontSize(14).text('This is to certify that', 0, 168, { align: 'center' });
  doc.fillColor('#c7d2fe').font('Helvetica-Bold').fontSize(34).text(cert.studentName, 0, 196, { align: 'center' });
  doc.fillColor('#94a3b8').font('Helvetica').fontSize(14).text('has successfully completed the course', 0, 252, { align: 'center' });
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(24).text(cert.courseName, 60, 280, { align: 'center', width: W - 120 });
  doc.fillColor('#94a3b8').font('Helvetica').fontSize(12)
    .text(`Instructor: ${cert.instructorName}`, 70, H - 118)
    .text(`Issued: ${new Date(cert.issuedAt).toDateString()}`, 70, H - 98)
    .text(`ID: ${cert.certificateId}`, 70, H - 78);
  doc.image(qr, W - 190, H - 170, { width: 110 });
  doc.fillColor('#64748b').fontSize(8).text('Scan to verify', W - 190, H - 56, { width: 110, align: 'center' });
  doc.end();
}

router.post('/:id/certificate', params('id'), auth.student, asyncHandler(async (req, res) => {
  const course = await Course.findById(req.params.id).populate('instructor', 'firstName lastName');
  if (!course) throw ApiError.notFound('Course not found');
  const e = await svc.requireEnrollment(course._id, req.user._id);
  if (e.progressPct < 100) throw ApiError.badRequest(`Finish the course first (progress ${e.progressPct}%)`);
  let cert = await Certificate.findOne({ course: course._id, student: req.user._id });
  if (!cert) {
    cert = await Certificate.create({
      certificateId: `ES-${crypto.randomBytes(5).toString('hex').toUpperCase()}`, course: course._id, student: req.user._id,
      studentName: req.user.fullName, courseName: course.name, instructorName: `${course.instructor.firstName} ${course.instructor.lastName}`,
    });
    gamification.award(req.user._id, 'certificate');
    notify(req.user._id, { type: 'certificate', title: 'Certificate issued', body: course.name, link: `/courses/${course._id}` });
    audit.record(req, 'certificate.issue', 'Certificate', cert._id);
  }
  await drawCertificate(res, cert);
}));

router.get('/certificates/verify/:certificateId', asyncHandler(async (req, res) => {
  const cert = await Certificate.findOne({ certificateId: String(req.params.certificateId).slice(0, 20) }).lean();
  if (!cert) return res.status(404).json({ status: false, valid: false, message: 'No certificate found with this ID' });
  ok(res, { valid: true, certificate: { certificateId: cert.certificateId, studentName: cert.studentName, courseName: cert.courseName, instructorName: cert.instructorName, issuedAt: cert.issuedAt } });
}));

/* ---------------- roster export (CSV / XLSX / PDF) ---------------- */
router.get('/:id/export', params('id'), auth.instructor, validate(Joi.object({ format: Joi.string().valid('csv', 'xlsx', 'pdf').default('csv') }), 'query'),
  asyncHandler(async (req, res) => {
    const course = await svc.getManagedCourse(req);
    const [enrollments, avgs] = await Promise.all([
      Enrollment.find({ course: course._id }).populate('student', 'firstName lastName email').lean(),
      QuizAttempt.aggregate([{ $match: { course: course._id } }, { $group: { _id: '$student', avg: { $avg: '$percentage' } } }]),
    ]);
    const avgMap = new Map(avgs.map((a) => [String(a._id), Math.round(a.avg)]));
    const head = ['Name', 'Email', 'Status', 'Progress %', 'Quiz avg %', 'Grade', 'Last activity'];
    const rows = enrollments.filter((e) => e.student).map((e) => [
      `${e.student.firstName} ${e.student.lastName}`, e.student.email, e.status, e.progressPct, avgMap.get(String(e.student._id)) ?? '', e.grade, e.lastActivityAt ? new Date(e.lastActivityAt).toISOString().slice(0, 10) : '',
    ]);
    const base = `${course.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-roster`;
    audit.record(req, 'course.export', 'Course', course._id, { format: req.query.format, rows: rows.length });

    if (req.query.format === 'xlsx') {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Roster');
      ws.addRow(head).font = { bold: true };
      rows.forEach((r) => ws.addRow(r));
      ws.columns.forEach((c) => { c.width = 22; });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${base}.xlsx"`);
      await wb.xlsx.write(res);
      return res.end();
    }
    if (req.query.format === 'pdf') {
      const doc = new PDFDocument({ margin: 40, size: 'A4' });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${base}.pdf"`);
      doc.pipe(res);
      doc.fontSize(18).fillColor('#4f46e5').text('EduStack · Course roster');
      doc.fontSize(12).fillColor('#111827').text(course.name).moveDown(0.3);
      doc.fontSize(9).fillColor('#6b7280').text(`Generated ${new Date().toLocaleString()} · ${rows.length} learners`).moveDown();
      rows.forEach((r, i) => {
        if (doc.y > 770) doc.addPage();
        doc.fontSize(10).fillColor(i % 2 ? '#374151' : '#111827').text(`${r[0]}  ·  ${r[1]}  ·  ${r[2]}  ·  progress ${r[3]}%  ·  quiz ${r[4] === '' ? '-' : `${r[4]}%`}  ·  grade ${r[5]}`);
      });
      return doc.end();
    }
    const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${base}.csv"`);
    res.send([head.join(','), ...rows.map((r) => r.map(cell).join(','))].join('\n'));
  }));

module.exports = router;
