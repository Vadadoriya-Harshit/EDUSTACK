const router = require('express').Router();
const Joi = require('joi');
const User = require('../../models/User');
const Notification = require('../../models/Notification');
const { authenticate } = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const { parsePage, pageResult } = require('../../utils/pagination');
const storage = require('../../services/storage.service');

router.use(authenticate);

const storedAvatar = (v, h) => (!v || storage.isValidUrl(v, 'avatar') ? v : h.error('any.invalid'));

router.patch(
  '/me',
  validate(
    Joi.object({
      firstName: Joi.string().trim().max(50),
      lastName: Joi.string().trim().max(50),
      bio: Joi.string().allow('').max(500),
      avatarUrl: Joi.string().max(500).allow('').custom(storedAvatar).messages({ 'any.invalid': 'Upload an avatar image instead of pasting a link' }),
      preferences: Joi.object({
        theme: Joi.string().valid('light', 'dark', 'system'),
        palette: Joi.string().valid('aurora', 'ocean', 'sunset', 'emerald', 'royal', 'cyber', 'amber', 'midnight', 'custom'),
        customColors: Joi.object({
          brand: Joi.string().pattern(/^#[0-9a-fA-F]{6}$/).required(),
          brand2: Joi.string().pattern(/^#[0-9a-fA-F]{6}$/).required(),
          brand3: Joi.string().pattern(/^#[0-9a-fA-F]{6}$/).required(),
        }),
        emailNotifications: Joi.boolean(),
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const { preferences, ...rest } = req.body;
    Object.assign(req.user, rest);
    if (preferences) {
      if (preferences.theme !== undefined) req.user.preferences.theme = preferences.theme;
      if (preferences.palette !== undefined) req.user.preferences.palette = preferences.palette;
      if (preferences.customColors !== undefined) req.user.preferences.customColors = preferences.customColors;
      if (preferences.emailNotifications !== undefined) req.user.preferences.emailNotifications = preferences.emailNotifications;
    }
    await req.user.save();
    res.json({ status: true, data: { user: req.user } });
  })
);

router.get(
  '/me/notifications',
  asyncHandler(async (req, res) => {
    const p = parsePage(req.query, { defaultLimit: 20, sortable: ['createdAt'] });
    const filter = { user: req.user._id, ...(req.query.unread === 'true' ? { readAt: { $exists: false } } : {}) };
    const [items, total, unread] = await Promise.all([
      Notification.find(filter).sort(p.sort).skip(p.skip).limit(p.limit).lean(),
      Notification.countDocuments(filter),
      Notification.countDocuments({ user: req.user._id, readAt: { $exists: false } }),
    ]);
    res.json({ status: true, data: { ...pageResult(items, total, p), unread } });
  })
);

router.patch(
  '/me/notifications/read-all',
  asyncHandler(async (req, res) => {
    await Notification.updateMany({ user: req.user._id, readAt: { $exists: false } }, { readAt: new Date() });
    res.json({ status: true });
  })
);

router.patch(
  '/me/notifications/:id/read',
  asyncHandler(async (req, res) => {
    const n = await Notification.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, { readAt: new Date() }, { new: true });
    if (!n) throw ApiError.notFound('Notification not found');
    res.json({ status: true, data: { notification: n } });
  })
);

module.exports = router;
