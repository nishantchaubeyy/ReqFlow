const router = require('express').Router();
const h = require('../controllers/historyController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', h.list);
router.delete('/', h.clearAll);
router.get('/:id', h.view);
router.post('/:id/replay', h.replay);
router.delete('/:id', h.remove);

module.exports = router;
