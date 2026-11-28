const router = require('express').Router();
const c = require('./auth.controller');
const v = require('./auth.validation');
const validate = require('../../middleware/validate');
const limits = require('../../middleware/rateLimit');
const { authenticate } = require('../../middleware/auth');

router.post('/register', limits.auth, validate(v.register), c.register);
router.post('/verify-otp', limits.auth, validate(v.verifyOtp), c.verifyOtp);
router.post('/resend-otp', limits.otp, validate(v.emailOnly), c.resendOtp);
router.post('/login', limits.auth, validate(v.login), c.login);
router.post('/logout', c.logout);
router.post('/forgot', limits.otp, validate(v.emailOnly), c.forgot);
router.post('/reset-password', limits.auth, validate(v.resetPassword), c.resetPassword);
router.post('/change-password', authenticate, validate(v.changePassword), c.changePassword);
router.get('/me', authenticate, c.me);
router.post('/2fa/setup', authenticate, limits.auth, c.twoFactorSetup);
router.post('/2fa/enable', authenticate, limits.auth, validate(v.twoFactorCode), c.twoFactorEnable);
router.post('/2fa/disable', authenticate, limits.auth, validate(v.twoFactorDisable), c.twoFactorDisable);

// Aliases so the legacy client keeps working until the redesigned UI lands.
router.post('/otp-verify', limits.auth, validate(v.verifyOtp), c.verifyOtp);
router.post('/verify-forgot-otp', limits.auth, validate(v.resetPassword), c.resetPassword);
router.post('/resend-forgot-otp', limits.otp, validate(v.emailOnly), c.forgot);
router.get('/user', authenticate, c.me);

module.exports = router;
