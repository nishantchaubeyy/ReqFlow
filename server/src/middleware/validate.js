const { validationResult } = require('express-validator');
const ApiError = require('../utils/ApiError');

// Runs after an express-validator chain: turns failures into one VALIDATION_ERROR.
function validate(req, _res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();
  const details = result.array().map((e) => ({ field: e.path || e.location, message: e.msg }));
  next(ApiError.validation('Invalid request data', details));
}

module.exports = validate;
