const os = require('os');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });
const Joi = require('joi');

const schema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  PORT: Joi.number().default(4000),
  MONGO_URI: Joi.string().required(),
  JWT_SECRET: Joi.string().min(32).required(),
  JWT_EXPIRES_IN: Joi.string().default('4d'),
  CLIENT_ORIGINS: Joi.string().default('http://localhost:5173'),
  ADMIN_EMAIL: Joi.string().email().allow('').optional(),
  ADMIN_PASSWORD: Joi.string().min(12).allow('').optional(),
  GEMINI_API_KEY: Joi.string().allow('').optional(),
  GEMINI_MODEL: Joi.string().default('gemini-3.5-flash-lite'),
  GEMINI_EMBED_MODEL: Joi.string().default('gemini-embedding-001'),
  RESEND_API_KEY: Joi.string().allow('').optional(),
  RESEND_FROM_EMAIL: Joi.string().default('Edustack <onboarding@resend.dev>'),
  EMAIL_USER: Joi.string().allow('').optional(),
  EMAIL_PASS: Joi.string().allow('').optional(),
  SMTP_USER: Joi.string().allow('').optional(),
  SMTP_PASS: Joi.string().allow('').optional(),
  SMTP_HOST: Joi.string().allow('').optional(),
  SMTP_PORT: Joi.number().default(465),
  STRIPE_SECRET_KEY: Joi.string().allow('').optional(),
  RAZORPAY_KEY_ID: Joi.string().allow('').optional(),
  RAZORPAY_KEY_SECRET: Joi.string().allow('').optional(),
  RAZORPAY_WEBHOOK_SECRET: Joi.string().allow('').optional(),
  UPLOAD_DIR: Joi.string().allow('').default(''),
  MAX_UPLOAD_MB: Joi.number().min(1).max(4096).default(300),
  MAX_RECORDING_MB: Joi.number().min(10).max(8192).default(1500),
  LIVE_MAX_PARTICIPANTS: Joi.number().min(2).max(50).default(12),
  IMAGEKIT_PUBLIC_KEY: Joi.string().allow('').optional(),
  IMAGEKIT_PRIVATE_KEY: Joi.string().allow('').optional(),
  IMAGEKIT_URL_ENDPOINT: Joi.string().allow('').optional(),
}).unknown(true);

const { value, error } = schema.validate(process.env, { abortEarly: false });
if (error) {
  const lines = error.details.map((d) => `  - ${d.message}`).join('\n');
  throw new Error(`Invalid environment configuration:\n${lines}\nSee server/.env.example`);
}

const vercelOrigins = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]
  .filter(Boolean)
  .map((host) => `https://${host}`);

module.exports = Object.freeze({
  env: value.NODE_ENV,
  isProd: value.NODE_ENV === 'production' || Boolean(process.env.VERCEL),
  isTest: value.NODE_ENV === 'test',
  port: value.PORT,
  mongoUri: value.MONGO_URI,
  jwt: { secret: value.JWT_SECRET, expiresIn: value.JWT_EXPIRES_IN },
  clientOrigins: [...new Set([...value.CLIENT_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean), ...vercelOrigins])],
  admin: { email: value.ADMIN_EMAIL || '', password: value.ADMIN_PASSWORD || '' },
  gemini: { apiKey: value.GEMINI_API_KEY || '', model: value.GEMINI_MODEL, embedModel: value.GEMINI_EMBED_MODEL },
  mail: {
    resendKey: value.RESEND_API_KEY || '', resendFrom: value.RESEND_FROM_EMAIL,
    user: value.EMAIL_USER || value.SMTP_USER || '', pass: (value.EMAIL_PASS || value.SMTP_PASS || '').replace(/\s/g, ''),
    host: value.SMTP_HOST || '', port: value.SMTP_PORT,
  },
  stripeKey: value.STRIPE_SECRET_KEY || '',
  razorpay: {
    keyId: (value.RAZORPAY_KEY_ID || '').trim(),
    keySecret: (value.RAZORPAY_KEY_SECRET || '').trim(),
    webhookSecret: (value.RAZORPAY_WEBHOOK_SECRET || '').trim(),
  },
  uploads: {
    dir: path.resolve(value.UPLOAD_DIR || (process.env.VERCEL ? path.join(os.tmpdir(), 'edustack-uploads') : path.join(__dirname, '..', '..', 'uploads'))),
    maxMb: value.MAX_UPLOAD_MB, maxRecordingMb: value.MAX_RECORDING_MB,
  },
  live: { maxParticipants: value.LIVE_MAX_PARTICIPANTS },
  imagekit: {
    publicKey: value.IMAGEKIT_PUBLIC_KEY || '', privateKey: value.IMAGEKIT_PRIVATE_KEY || '',
    urlEndpoint: value.IMAGEKIT_URL_ENDPOINT || '',
  },
});
