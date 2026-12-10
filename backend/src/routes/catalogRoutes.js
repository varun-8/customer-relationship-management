const express = require('express');
const router = express.Router();
router.param('id', require('../utils/input').validObjectIdParam);
const c = require('../controllers/catalogController');
const { protect } = require('../middlewares/authMiddleware');
const { requireOwnerOrAdmin } = require('../middlewares/roleMiddleware');

router.use(protect);

// everyone signed in can read the catalog (the phone and the quotation form need it)
router.get('/', c.getCatalog);
router.get('/categories', c.listCategories);
router.get('/items', c.listItems);

// only the owner or an admin changes it
router.post('/categories', requireOwnerOrAdmin, c.createCategory);
router.put('/categories/reorder', requireOwnerOrAdmin, c.reorderCategories);
router.put('/categories/:id', requireOwnerOrAdmin, c.updateCategory);
router.delete('/categories/:id', requireOwnerOrAdmin, c.deleteCategory);
router.post('/items', requireOwnerOrAdmin, c.createItem);
router.post('/items/import', requireOwnerOrAdmin, c.bulkImport);
router.put('/items/:id', requireOwnerOrAdmin, c.updateItem);
router.delete('/items/:id', requireOwnerOrAdmin, c.deleteItem);

module.exports = router;
