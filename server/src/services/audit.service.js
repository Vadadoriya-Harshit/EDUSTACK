const ActivityLog = require('../models/ActivityLog');

// Fire-and-forget: audit failures must never break the user's request.
function record(req, action, entityType, entityId, meta) {
  ActivityLog.create({
    actor: req?.user?._id,
    actorRole: req?.user?.role,
    action,
    entityType,
    entityId: entityId ? String(entityId) : undefined,
    meta,
    ip: req?.ip,
  }).catch((e) => console.error('[audit]', e.message));
}

module.exports = { record };
