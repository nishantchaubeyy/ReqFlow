const rateLimit = require('express-rate-limit');
const ApiError = require('../utils/ApiError');

function limiter(windowMs, max, keyFn) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: keyFn,
    handler: (_req, _res, next) =>
      next(new ApiError(429, 'RATE_LIMITED', 'Too many requests, slow down')),
  });
}

// 100 requests / 15 min / IP on auth routes (PDF §19.3)
const authLimiter = limiter(15 * 60 * 1000, 100, (req) => req.ip);

// 60 / min / user on /api/execute
const executeLimiter = limiter(60 * 1000, 60, (req) => (req.user && req.user._id ? req.user._id.toString() : req.ip));

module.exports = { authLimiter, executeLimiter };
