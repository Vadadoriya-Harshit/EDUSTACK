const ApiError = require('../utils/ApiError');

// validate(schema, 'body' | 'query' | 'params') — replaces the request part with the cleaned value.
module.exports = (schema, part = 'body') => (req, _res, next) => {
  const { value, error } = schema.validate(req[part], { abortEarly: false, stripUnknown: true, convert: true });
  if (error) {
    const details = error.details.map((d) => ({ field: d.path.join('.'), message: d.message.replace(/"/g, '') }));
    return next(ApiError.badRequest(details.map((d) => d.message).join('; '), details));
  }
  req[part] = value;
  next();
};
