const router = require('express').Router();
const { body } = require('express-validator');
const c = require('../controllers/collectionController');
const { requireAuth } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(requireAuth);

const nameRule = body('name').isString().trim().isLength({ min: 1, max: 80 }).withMessage('name must be 1 to 80 characters');
const descRule = body('description').optional().isString().trim().isLength({ max: 300 }).withMessage('description max 300 characters');

router.get('/', c.list);
router.post('/', nameRule, descRule, validate, c.create);
router.put('/:id', [
  body('name').optional().isString().trim().isLength({ min: 1, max: 80 }),
  body('description').optional().isString().trim().isLength({ max: 300 }),
], validate, c.update);
router.delete('/:id', c.remove);

// Saved requests inside a collection
const saveRules = [
  body('name').isString().trim().isLength({ min: 1, max: 120 }).withMessage('name max 120 characters'),
  body('method').isString().customSanitizer((v) => String(v).toUpperCase()).isIn(['GET', 'POST', 'PUT', 'DELETE']),
  body('url').isString().trim().isLength({ min: 1, max: 2048 }),
  body('headers').optional().isObject(),
  body('body').optional({ nullable: true }),
];

router.get('/:id/requests', c.listRequests);
router.post('/:id/requests', saveRules, validate, c.saveRequest);

module.exports = router;
