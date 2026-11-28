const Joi = require('joi');

const password = Joi.string()
  .min(8)
  .max(128)
  .pattern(/[A-Za-z]/, 'letter')
  .pattern(/\d/, 'number')
  .messages({ 'string.pattern.name': 'Password must contain at least one letter and one number' });
const email = Joi.string().email().lowercase().trim().required();

module.exports = {
  register: Joi.object({
    username: Joi.string().alphanum().min(3).max(30).required(),
    email,
    firstName: Joi.string().trim().min(1).max(50).required(),
    lastName: Joi.string().trim().min(1).max(50).required(),
    password: password.required(),
    dob: Joi.date().iso().max('now').required(),
    // Self-service signup can only create students or instructors, never admins.
    userType: Joi.string().valid('student', 'instructor').required(),
  }),
  verifyOtp: Joi.object({ email, otp: Joi.string().length(6).pattern(/^\d+$/).required() }),
  emailOnly: Joi.object({ email }),
  login: Joi.object({ email, password: Joi.string().max(128).required(), code: Joi.string().pattern(/^\d{6}$/).optional() }),
  twoFactorCode: Joi.object({ code: Joi.string().pattern(/^\d{6}$/).required() }),
  twoFactorDisable: Joi.object({ password: Joi.string().max(128).required(), code: Joi.string().pattern(/^\d{6}$/).required() }),
  resetPassword: Joi.object({ email, otp: Joi.string().length(6).pattern(/^\d+$/).required(), password: password.required() }),
  changePassword: Joi.object({ currentPassword: Joi.string().required(), newPassword: password.required() }),
};
