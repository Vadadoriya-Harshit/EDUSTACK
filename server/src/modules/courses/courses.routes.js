const router = require('express').Router();
const c = require('./courses.controller');
const v = require('./courses.validation');
const validate = require('../../middleware/validate');
const auth = require('../../middleware/auth');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const svc = require('./courses.service');
const Joi = require('joi');

const idParams = (...names) => validate(Joi.object(Object.fromEntries(names.map((n) => [n, v.id.required()]))).unknown(true), 'params');

// Public catalog
router.get('/', validate(v.list, 'query'), c.list);
router.get('/categories', c.categories);

// Role-specific lists (must precede /:id)
router.get('/mine', auth.instructor, c.mine);
router.get('/enrolled', auth.student, c.enrolled);

router.post('/', auth.instructor, validate(v.create), c.create);
router.get('/:id', idParams('id'), auth.optionalAuth, c.get);
router.put('/:id', idParams('id'), auth.instructor, validate(v.update), c.update);
router.patch('/:id/status', idParams('id'), auth.instructor, validate(v.status), c.setStatus);
router.delete('/:id', idParams('id'), auth.instructor, c.remove);

// Lessons
router.post('/:id/sessions', idParams('id'), auth.instructor, validate(v.session), c.addSession);
router.delete('/:id/sessions/:sessionId', idParams('id', 'sessionId'), auth.instructor, c.removeSession);
router.put('/:id/sessions/:sessionId/complete', idParams('id', 'sessionId'), auth.student, c.completeSession);

// Quizzes
router.post('/:id/quizzes', idParams('id'), auth.instructor, validate(v.quiz), c.addQuiz);
router.put('/:id/quizzes/:quizId', idParams('id', 'quizId'), auth.instructor, validate(v.quiz), c.updateQuiz);
router.delete('/:id/quizzes/:quizId', idParams('id', 'quizId'), auth.instructor, c.removeQuiz);
router.get('/:id/quizzes/:quizId', idParams('id', 'quizId'), auth.anyUser, c.getQuiz);
router.post('/:id/quizzes/:quizId/submit', idParams('id', 'quizId'), auth.student, validate(v.submitQuiz), c.submitQuiz);
router.get('/:id/quizzes/:quizId/attempts', idParams('id', 'quizId'), auth.anyUser, c.quizAttempts);

// Enrollment & roster
router.post('/:id/enroll', idParams('id'), auth.student, c.enroll);
router.get('/:id/students', idParams('id'), auth.instructor, c.students);
router.patch('/:id/students/:studentId/block', idParams('id', 'studentId'), auth.instructor, validate(v.block), c.setStudentBlocked);

module.exports = router;
