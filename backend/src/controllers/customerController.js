const Customer = require('../models/Customer');
const CustomerForm = require('../models/CustomerForm');
const LostSale = require('../models/LostSale');
const { createWithUniqueId } = require('../utils/idGenerator');
const { syncCustomerCommission, cancelCustomerCommission } = require('../utils/commissionSync');
const { containsRegex } = require('../utils/text');
const { staffNameRegex } = require('../utils/staff');
const { toDateString } = require('../utils/date');
const { cleanData } = require('../utils/input');

// @desc Get all customers with dynamic search, filter, sort & pagination
// @route GET /api/customers
const getCustomers = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 15,
      search = '',
      customerType,
      status,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      startDate,
      endDate,
    } = req.query;

    if (['search', 'customerType', 'status', 'sortBy', 'sortOrder', 'startDate', 'endDate', 'page', 'limit'].some((k) => req.query[k] !== undefined && typeof req.query[k] !== 'string')) {
      return res.status(400).json({ success: false, message: 'Filters must be plain text' });
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(500, Math.max(1, parseInt(limit, 10) || 15));
    // apps that fetch every page for themselves don't need the totals recalculated on each page
    const wantSummary = String(req.query.summary ?? '1') !== '0';
    const skip = (pageNum - 1) * limitNum;

    const query = {};

    // Date range filter with validation
    const isValidDate = (d) => d && d !== 'undefined' && d !== 'null' && !isNaN(new Date(d).getTime());
    if (isValidDate(startDate) || isValidDate(endDate)) {
      query.createdAt = {};
      if (isValidDate(startDate)) query.createdAt.$gte = new Date(startDate);
      if (isValidDate(endDate)) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.createdAt.$lte = end;
      }
    }

    // Customer Type filter if provided
    if (customerType && customerType !== 'all' && customerType !== 'undefined') {
      query['data.customerType'] = customerType;
    }

    // Status filter if provided (treat legacy 'Lost Sale' uniformly with 'Lost')
    if (status && status !== 'all' && status !== 'undefined') {
      if (status === 'Lost' || status === 'Lost Sale') {
        query['data.status'] = { $in: ['Lost', 'Lost Sale', 'Sale Lost'] };
      } else {
        query['data.status'] = status;
      }
    }

    // Dynamic search across Customer ID, and dynamic data fields
    if (search && search.trim() !== '') {
      const searchRegex = containsRegex(search);
      query.$or = [
        { customerId: searchRegex },
        { 'data.customerName': searchRegex },
        { 'data.phone': searchRegex },
        { 'data.location': searchRegex },
        { 'data.salesperson': searchRegex },
        { 'data.status': searchRegex },
        { 'data.houseStage': searchRegex },
        { 'data.email': searchRegex },
        { 'data.customerType': searchRegex },
        { 'data.requirements': searchRegex },
        { notes: searchRegex },
      ];
    }

    // Role-based record scoping for employees (view only their own records)
    if (req.user && req.user.role === 'employee') {
      const employeeFilter = {
        $or: [
          { 'createdBy.userId': req.user._id },
          // whole name, ignoring a "(role)" suffix: "Varun" must not see "Varun S" leads
          { 'data.salesperson': staffNameRegex(req.user.name) },
        ],
      };

      if (query.$or) {
        query.$and = [{ $or: query.$or }, employeeFilter];
        delete query.$or;
      } else {
        query.$or = employeeFilter.$or;
      }
    }

    // Build sort
    const sort = {};
    const direction = sortOrder === 'asc' ? 1 : -1;
    // only real, plain field names can be sorted on
    const sortField = /^(createdAt|updatedAt|customerId|status|data\.[A-Za-z0-9_]{1,60})$/.test(sortBy) ? sortBy : 'createdAt';
    sort[sortField] = direction;
    sort._id = direction; // a stable order, so pages never repeat or skip a record

    // The totals on the dashboard cards are worked out inside the database, in one pass, instead of loading every
    // matching customer into the server on each refresh (the desktop refreshes every few seconds).
    const num = (field) => ({ $convert: { input: field, to: 'double', onError: 0, onNull: 0 } });
    const summaryPipeline = [
      { $match: query },
      {
        $project: {
          customerType: '$data.customerType',
          value: { $cond: [{ $gt: [num('$data.quotationValue'), 0] }, num('$data.quotationValue'), num('$data.tileBudget')] },
          stage: { $cond: [{ $gt: [{ $strLenCP: { $convert: { input: '$data.status', to: 'string', onError: '', onNull: '' } } }, 0] }, '$data.status', { $ifNull: ['$status', ''] }] },
        },
      },
      {
        $group: {
          _id: null,
          buildingOwnersCount: { $sum: { $cond: [{ $eq: ['$customerType', 'Building Owner'] }, 1, 0] } },
          totalQuotationsValue: { $sum: { $cond: [{ $gt: ['$value', 0] }, '$value', 0] } },
          activeFollowupsCount: { $sum: { $cond: [{ $in: ['$stage', ['Follow-up', 'In Progress']] }, 1, 0] } },
          confirmedOrdersCount: { $sum: { $cond: [{ $eq: ['$stage', 'Order Confirmed'] }, 1, 0] } },
        },
      },
    ];

    const [total, customers, summaryRows] = await Promise.all([
      Customer.countDocuments(query),
      Customer.find(query)
        .sort(sort)
        .skip(skip)
        .limit(limitNum)
        .populate('createdBy.userId', 'name email role')
        .lean(),
      wantSummary ? Customer.aggregate(summaryPipeline) : [],
    ]);

    const totals = summaryRows[0] || {};
    const buildingOwnersCount = totals.buildingOwnersCount || 0;
    const totalQuotationsValue = totals.totalQuotationsValue || 0;
    const activeFollowupsCount = totals.activeFollowupsCount || 0;
    const confirmedOrdersCount = totals.confirmedOrdersCount || 0;

    res.json({
      success: true,
      data: customers,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        pages: Math.ceil(total / limitNum) || 1,
      },
      ...(wantSummary
        ? { summary: { total, buildingOwnersCount, totalQuotationsValue, activeFollowupsCount, confirmedOrdersCount } }
        : {}),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Get single customer by ID
// @route GET /api/customers/:id
const getCustomerById = async (req, res) => {
  try {
    const { id } = req.params;

    const customer = await Customer.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { customerId: id }],
    }).lean();

    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }

    // Also fetch the form configuration used by this customer or active form
    const formConfig = await CustomerForm.findOne({ version: customer.formVersion })
      || await CustomerForm.findOne({ status: 'published' }).sort({ version: -1 });

    res.json({
      success: true,
      data: customer,
      formConfig,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Helper to sync Customer Lost Sale state with LostSale collection
const syncCustomerLostSaleStatus = async (customer, mergedData, user) => {
  try {
    const statusVal = customer.status || mergedData.status || '';
    const isLost = String(statusVal).toLowerCase().includes('lost');
    const query = {
      $or: [
        { customerRef: customer._id },
        { customerId: customer.customerId },
        // an entry typed in by hand (linked to no customer) is recognised by its phone number
        ...(mergedData.phone ? [{ phone: mergedData.phone, customerRef: null, customerId: { $in: [null, ''] } }] : []),
      ],
    };

    if (isLost) {
      const existing = await LostSale.findOne(query);
      const reqArr = Array.isArray(mergedData.requirement)
        ? mergedData.requirement
        : (mergedData.requirement ? [mergedData.requirement] : ['Tile']);

      if (existing) {
        existing.status = 'lost';
        existing.quoteValue = Number(mergedData.quotationValue || mergedData.tileBudget || existing.quoteValue || 0);
        existing.salesperson = mergedData.salesperson || existing.salesperson || 'Staff';
        existing.customerName = mergedData.customerName || existing.customerName;
        existing.phone = mergedData.phone || existing.phone;
        await existing.save();
      } else {
        await LostSale.create({
          customerId: customer.customerId,
          customerRef: customer._id,
          customerName: mergedData.customerName || 'Unknown Customer',
          customerType: customer.customerType || mergedData.customerType || 'Building Owner',
          requirements: reqArr,
          phone: mergedData.phone || '',
          quoteValue: Number(mergedData.quotationValue || mergedData.tileBudget || 0),
          products: reqArr,
          salesperson: mergedData.salesperson || user?.name || 'Staff',
          lostReason: mergedData.lostReason || 'Pipeline Status updated to Lost in Customer Section',
          competitor: mergedData.lostCompetitor || 'Unknown Dealer',
          priceDifference: Number(mergedData.priceDifference || 0),
          date: new Date(),
          dateString: toDateString(new Date()),
          notes: customer.notes || '',
          status: 'lost',
          createdBy: {
            userId: user?._id,
            name: user?.name || 'Staff',
            role: user?.role || 'employee',
          },
        });
      }
    } else {
      // If status is updated away from Lost to another section, remove non-win_back records from Lost Sales collection
      await LostSale.deleteMany({ ...query, status: { $ne: 'win_back' } });
    }
  } catch (err) {
    console.warn('Error in syncCustomerLostSaleStatus:', err.message);
  }
};

// @desc Create a new customer (Atomic Customer ID generation + dynamic data)
// @route POST /api/customers
const createCustomer = async (req, res) => {
  try {
    // req.sanitizedCustomerData was verified & prepared by validateCustomerData middleware
    const customerData = req.sanitizedCustomerData || req.body.data || {};
    const formVersion = req.activeFormVersion || 1;

    const rawCreateStatus = customerData.status || req.body.status || 'New Lead';
    const normalizedCreateStatus =
      rawCreateStatus === 'Lost Sale' || rawCreateStatus === 'Sale Lost'
        ? 'Lost'
        : rawCreateStatus;
    if (customerData.status === 'Lost Sale' || customerData.status === 'Sale Lost') {
      customerData.status = 'Lost';
    }

    const customer = await createWithUniqueId((customerId) =>
      Customer.create({
        customerId,
        formVersion,
        data: customerData,
        status: normalizedCreateStatus,
        notes: req.body.notes || '',
        createdBy: {
          userId: req.user?._id,
          name: req.user?.name || 'Showroom Employee',
          role: req.user?.role || 'employee',
        },
      })
    );
    const { customerId } = customer;

    await syncCustomerLostSaleStatus(customer, customerData, req.user);
    await syncCustomerCommission(customer, customerData, req.user);

    res.status(201).json({
      success: true,
      message: `Customer ${customerId} created successfully`,
      data: customer,
    });
  } catch (error) {
    console.error('Error creating customer:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Update customer dynamic information
// @route PUT /api/customers/:id
const updateCustomer = async (req, res) => {
  try {
    const { id } = req.params;

    const customer = await Customer.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { customerId: id }],
    });

    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }

    const customerData = req.sanitizedCustomerData || req.body.data || {};

    // Safely extract existing data regardless of whether it is a Mongoose Map, standard Map, or plain JS object
    let existingData = {};
    if (customer.data) {
      if (customer.data instanceof Map) {
        existingData = Object.fromEntries(customer.data);
      } else if (typeof customer.data.toObject === 'function') {
        existingData = customer.data.toObject();
      } else if (typeof customer.data === 'object') {
        existingData = { ...customer.data };
      }
    }

    // Merge existing data with new updated fields
    const mergedData = { ...existingData, ...customerData };
    if (mergedData.status === 'Lost Sale' || mergedData.status === 'Sale Lost') {
      mergedData.status = 'Lost';
    }

    customer.data = mergedData;
    customer.markModified('data');

    if (req.body.notes !== undefined) customer.notes = req.body.notes;
    if (req.body.status) {
      customer.status =
        req.body.status === 'Lost Sale' || req.body.status === 'Sale Lost'
          ? 'Lost'
          : req.body.status;
    } else if (mergedData.status) {
      customer.status = mergedData.status;
    }

    customer.updatedBy = {
      userId: req.user?._id,
      name: req.user?.name || 'Staff',
      role: req.user?.role || 'employee',
    };
    customer.updatedAt = new Date();

    await customer.save();

    await syncCustomerLostSaleStatus(customer, mergedData, req.user);
    await syncCustomerCommission(customer, mergedData, req.user);

    res.json({
      success: true,
      message: `Customer ${customer.customerId} updated successfully`,
      data: customer,
    });
  } catch (error) {
    console.error('Error updating customer:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Delete a customer
// @route DELETE /api/customers/:id
const deleteCustomer = async (req, res) => {
  try {
    const { id } = req.params;

    // Check if user is an employee - employees are forbidden from deleting records
    if (req.user && req.user.role === 'employee') {
      return res.status(403).json({
        success: false,
        message: 'Access Denied: Showroom salespersons and employees are not permitted to delete customer records.',
      });
    }

    const customer = await Customer.findOneAndDelete({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { customerId: id }],
    });

    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }

    await cancelCustomerCommission(customer, req.user);

    res.json({
      success: true,
      message: `Customer ${customer.customerId} removed successfully`,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Lookup customer by phone number to detect repeat/existing customers
// @route GET /api/customers/lookup-phone/:phone
const lookupCustomerByPhone = async (req, res) => {
  try {
    const { phone } = req.params;
    if (!phone) {
      return res.status(400).json({ success: false, message: 'Phone number is required' });
    }

    const cleanPhone = String(phone).replace(/[^0-9]/g, '');
    if (cleanPhone.length < 10) {
      return res.json({ success: true, exists: false });
    }

    const last10 = cleanPhone.slice(-10);

    // Search for any customer matching the 10-digit number
    const matchingCustomers = await Customer.find({
      'data.phone': { $regex: last10 },
    }).sort({ createdAt: -1 }).lean();

    if (!matchingCustomers || matchingCustomers.length === 0) {
      return res.json({ success: true, exists: false });
    }

    const latestDoc = matchingCustomers[0];
    const d = latestDoc.data instanceof Map ? Object.fromEntries(latestDoc.data) : (latestDoc.data || {});

    // Count past orders
    const pastOrders = matchingCustomers.filter((c) => {
      const cd = c.data instanceof Map ? Object.fromEntries(c.data) : (c.data || {});
      return cd.status === 'Order Confirmed';
    });

    res.json({
      success: true,
      exists: true,
      count: matchingCustomers.length,
      customer: {
        _id: latestDoc._id,
        customerId: latestDoc.customerId,
        customerName: d.customerName || 'Existing Customer',
        customerType: d.customerType || 'Building Owner',
        phone: d.phone,
        location: d.location || '',
        salesperson: d.salesperson || '',
        leadSource: d.leadSource || 'Walk-in',
        tileBudget: d.tileBudget || '',
        lastOrderValue: d.orderValue || d.quotationValue || 0,
        pastOrdersCount: pastOrders.length,
        status: d.status,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Bulk import customers from CSV/JSON and update ID sequence counter
// @route POST /api/customers/bulk-import
const bulkImportCustomers = async (req, res) => {
  try {
    const { rows = [] } = req.body;
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ success: false, message: 'No customer data rows provided for import.' });
    }

    if (rows.length > 20000) {
      return res.status(400).json({ success: false, message: 'Import at most 20,000 rows at a time.' });
    }

    const Sequence = require('../models/Sequence');
    let successCount = 0;
    let maxIdVal = 0;

    let seqDoc = await Sequence.findOne({ key: 'customer_id' });
    if (!seqDoc) {
      seqDoc = await Sequence.create({
        key: 'customer_id',
        prefix: 'CUS-',
        currentValue: 1,
        startValue: 1,
        padding: 6,
        step: 1,
      });
    }

    let currentSeqNum = seqDoc.currentValue;
    const docsToInsert = [];

    for (const item of rows) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue; // blank or broken rows are skipped
      const customerData = cleanData(item.data ? (item.data instanceof Map ? Object.fromEntries(item.data) : item.data) : item);

      let customerId = item.customerId || customerData.customerId;
      customerId = typeof customerId === 'string' || typeof customerId === 'number' ? String(customerId).trim().slice(0, 40) : undefined;
      if (!customerId) {
        currentSeqNum++;
        const padded = String(currentSeqNum).padStart(seqDoc.padding || 6, '0');
        customerId = `${seqDoc.prefix || 'CUS-'}${padded}`;
      } else {
        const numMatch = customerId.match(/\d+/);
        if (numMatch) {
          const num = parseInt(numMatch[0], 10);
          if (num > maxIdVal) maxIdVal = num;
        }
      }

      docsToInsert.push({
        customerId,
        formVersion: item.formVersion || 1,
        data: customerData,
        notes: item.notes || customerData.notes || 'Imported via Data Hub',
        createdBy: {
          userId: req.user?._id,
          name: req.user?.name || 'Showroom Owner',
          role: req.user?.role || 'owner',
        },
      });
      successCount++;
    }

    if (docsToInsert.length > 0) {
      const bulkOps = docsToInsert.map((doc) => ({
        updateOne: {
          filter: { customerId: doc.customerId },
          update: {
            $set: {
              formVersion: doc.formVersion,
              data: doc.data,
              notes: doc.notes,
              updatedBy: doc.createdBy,
              updatedAt: new Date(),
            },
            $setOnInsert: {
              customerId: doc.customerId,
              createdBy: doc.createdBy,
              createdAt: new Date(),
            },
          },
          upsert: true,
        },
      }));

      await Customer.bulkWrite(bulkOps, { ordered: false });

      // imported rows that are confirmed orders with a referrer earn commission too
      const withReferrer = docsToInsert.filter((doc) => String(doc.data?.referrer || '').trim() && doc.data?.status === 'Order Confirmed');
      if (withReferrer.length > 0) {
        const saved = await Customer.find({ customerId: { $in: withReferrer.map((doc) => doc.customerId) } });
        for (const customer of saved) await syncCustomerCommission(customer, customer.data, req.user);
      }

      const newMax = Math.max(currentSeqNum, maxIdVal);
      await Sequence.findOneAndUpdate(
        { key: 'customer_id' },
        { $max: { currentValue: newMax } },
        { upsert: true }
      );
    }

    res.json({
      success: true,
      importedCount: successCount,
      message: `Successfully bulk imported ${successCount} records into CRM database!`,
    });
  } catch (error) {
    console.error('Bulk import error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
  deleteCustomer,
  lookupCustomerByPhone,
  bulkImportCustomers,
  syncCustomerLostSaleStatus,
};
