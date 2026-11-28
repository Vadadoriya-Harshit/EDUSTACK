const router = require('express').Router();
const multer = require('multer');
const fsp = require('fs/promises');
const config = require('../../config/env');
const auth = require('../../middleware/auth');
const limits = require('../../middleware/rateLimit');
const storage = require('../../services/storage.service');
const { sniff, POLICIES } = require('../../utils/fileSniff');
const audit = require('../../services/audit.service');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');

const cleanName = (n = 'file') => n.replace(/[^\w.\- ()]+/g, '_').slice(-100);

// POST /api/uploads?purpose=avatar|thumbnail|lesson|attachment|submission|chat  (multipart, field "file")
router.post('/', auth.anyUser, limits.upload, (req, res, next) => {
  const policy = POLICIES[req.query.purpose];
  if (!policy) return next(ApiError.badRequest('Unknown upload purpose'));
  if (!policy.roles.includes(req.user.role)) return next(ApiError.forbidden('Your role cannot upload this kind of file'));
  const maxMb = policy.mb || config.uploads.maxMb;
  req.policy = policy;
  multer({ storage: multer.diskStorage({ destination: storage.tmpPath(''), filename: (_r, _f, cb) => cb(null, `up-${Date.now()}-${storage.randomName('part')}`) }), limits: { fileSize: maxMb * 1024 * 1024, files: 1 } })
    .single('file')(req, res, (err) => {
      if (err && err.code === 'LIMIT_FILE_SIZE') return next(ApiError.badRequest(`File too large. Maximum is ${maxMb} MB for this upload.`));
      next(err);
    });
}, asyncHandler(async (req, res) => {
  if (!req.file) throw ApiError.badRequest('No file received');
  const tmp = req.file.path;
  try {
    const fh = await fsp.open(tmp, 'r');
    const head = Buffer.alloc(4100);
    const { bytesRead } = await fh.read(head, 0, 4100, 0);
    await fh.close();
    const type = sniff(head.subarray(0, bytesRead), req.file.originalname);
    if (!type || !req.policy.kinds.includes(type.kind)) {
      throw ApiError.badRequest(`This file type is not allowed here. Allowed: ${req.policy.kinds.join(', ')}.`);
    }
    const moved = await storage.moveInto(tmp, req.query.purpose, storage.randomName(type.ext));
    audit.record(req, 'upload', 'File', moved.url, { purpose: req.query.purpose, size: req.file.size, mime: type.mime });
    res.status(201).json({ status: true, data: { url: moved.url, name: cleanName(req.file.originalname), size: req.file.size, mime: type.mime, kind: type.kind } });
  } catch (e) {
    await fsp.unlink(tmp).catch(() => {});
    throw e;
  }
}));

module.exports = router;
