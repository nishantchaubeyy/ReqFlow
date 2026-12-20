const router = require('express').Router();
const { body } = require('express-validator');
const { execute } = require('../controllers/executeController');
const { requireAuth } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { executeLimiter } = require('../middleware/rateLimit');

const METHODS = ['GET', 'POST', 'PUT', 'DELETE'];

const executeRules = [
  body('method').isString().customSanitizer((v) => String(v).toUpperCase()).isIn(METHODS).withMessage('method must be GET, POST, PUT or DELETE'),
  body('url').isString().trim().notEmpty().isLength({ max: 2048 }).withMessage('url required (max 2048 chars)'),
  body('headers').optional().isObject().withMessage('headers must be an object')
    .bail()
    .custom((headers) => {
      const keys = Object.keys(headers);
      if (keys.length > 30) throw new Error('headers: max 30 entries');
      for (const k of keys) {
        if (k.length > 100 || String(headers[k]).length > 500) throw new Error('header name/value too long');
      }
      return true;
    }),
  body('body').optional({ nullable: true }).custom((value) => {
    if (value !== undefined && value !== null && JSON.stringify(value).length > 100 * 1024) {
      throw new Error('body exceeds 100 KB');
    }
    return true;
  }),
  body('timeoutMs').optional().isInt({ min: 1000, max: 30000 }).withMessage('timeoutMs must be 1000 to 30000'),
];

router.post('/', requireAuth, executeLimiter, executeRules, validate, execute);

module.exports = router;
