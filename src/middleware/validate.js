const { AppError } = require('../utils');

const validate = (schema, source = 'body') => (req, res, next) => {
  const { value, error } = schema.validate(req[source], { abortEarly: false, stripUnknown: true });
  if (error) {
    return next(new AppError(400, 'Validation failed', error.details.map((d) => d.message)));
  }
  req[source] = value;
  next();
};

module.exports = { validate };
