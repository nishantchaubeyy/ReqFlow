const env = require('../config/env');
const ApiError = require('../utils/ApiError');

function notFoundHandler(_req, res) {
  res.status(404).json({
    success: false,
    error: { code: 'NOT_FOUND', message: 'Endpoint does not exist', details: [] },
  });
}

// One error shape for the whole API (PDF §20).
function errorHandler(err, _req, res, _next) {
  let e = err;

  if (err.name === 'CastError' || err.kind === 'ObjectId') {
    e = ApiError.notFound('Invalid id');
  } else if (err.code === 11000) {
    e = ApiError.conflict('Resource already exists');
  } else if (err.name === 'ValidationError' && err.errors) {
    e = ApiError.validation(
      'Invalid request data',
      Object.entries(err.errors).map(([field, v]) => ({ field, message: v.message }))
    );
  } else if (!err.status && !(err instanceof ApiError)) {
    if (env.nodeEnv !== 'test') console.error('Unhandled error:', err);
    e = ApiError.server();
  }

  const status = e.status || 500;
  const details = env.nodeEnv === 'production' && status >= 500 ? [] : e.details || [];
  res.status(status).json({
    success: false,
    error: { code: e.code || 'SERVER_ERROR', message: e.message || 'Unexpected error', details },
  });
}

module.exports = { errorHandler, notFoundHandler };
