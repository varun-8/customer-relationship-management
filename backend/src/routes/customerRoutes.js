const express = require('express');
const router = express.Router();
const {
  getCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
  deleteCustomer,
  lookupCustomerByPhone,
  bulkImportCustomers,
  bulkUpdateCustomers,
  findDuplicateCustomers,
  mergeCustomers,
} = require('../controllers/customerController');
const { protect } = require('../middlewares/authMiddleware');
const { validateCustomerData } = require('../middlewares/validateCustomer');

// Protect all customer routes
router.use(protect);
router.use(require('../middlewares/readCache').readCache());

router.get('/', getCustomers);
router.get('/duplicates', findDuplicateCustomers);
router.get('/lookup-phone/:phone', lookupCustomerByPhone);
router.post('/bulk-import', bulkImportCustomers);
router.post('/bulk-update', bulkUpdateCustomers);
router.post('/merge', mergeCustomers);
router.get('/:id', getCustomerById);
router.post('/', validateCustomerData, createCustomer);
router.put('/:id', validateCustomerData, updateCustomer);
router.delete('/:id', deleteCustomer);

module.exports = router;
