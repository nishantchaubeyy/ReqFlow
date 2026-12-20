const router = require('express').Router();
const { body } = require('express-validator');
const r = require('../controllers/requestController');
const { requireAuth } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(requireAuth);

router.put('/:id', [
  body('name').optional().isString().trim().isLength({ min: 1, max: 120 }),
  body('method').optional().isString().customSanitizer((v) => String(v).toUpperCase()).isIn(['GET', 'POST', 'PUT', 'DELETE']),
  body('url').optional().isString().trim().isLength({ min: 1, max: 2048 }),
  body('headers').optional().isObject(),
  body('body').optional({ nullable: true }),
  body('collection').optional().isMongoId(),
], validate, r.update);

router.delete('/:id', r.remove);

module.exports = router;
