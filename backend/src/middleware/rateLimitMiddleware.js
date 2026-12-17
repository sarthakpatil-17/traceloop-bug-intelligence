const rateLimit = require('express-rate-limit');
const { env } = require('../config/env');

const authRateLimiter = rateLimit({
  windowMs: env.authRateLimitWindowMs,
  max: env.authRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.isTest && process.env.ENABLE_RATE_LIMIT_TEST !== 'true',
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many authentication attempts. Please try again later.',
      errors: [],
    });
  },
});

module.exports = { authRateLimiter };
