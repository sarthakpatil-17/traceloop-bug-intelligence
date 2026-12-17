const { validationResult } = require('express-validator');
const ApiError = require('../utils/ApiError');

const validate = (req, _res, next) => {
  const result = validationResult(req);
  if (result.isEmpty()) {
    return next();
  }

  const formatted = result.array().map((item) => ({
    field: item.path || item.param,
    message: item.msg,
  }));

  return next(new ApiError(400, 'Validation failed', formatted));
};

module.exports = validate;
