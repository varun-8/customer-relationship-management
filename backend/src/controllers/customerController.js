const Customer = require('../models/Customer');
const CustomerForm = require('../models/CustomerForm');
const LostSale = require('../models/LostSale');
const { createWithUniqueId } = require('../utils/idGenerator');
const { syncCustomerCommission, cancelCustomerCommission } = require('../utils/commissionSync');
const { containsRegex } = require('../utils/text');
const { staffNameRegex, isSameStaff } = require('../utils/staff');
const { toDateString } = require('../utils/date');
const { cleanData } = require('../utils/input');
const { CONFIRMED_STATUS_VALUES, canonicalStage, validOrderAmount, LOST_STATUS_VALUES, isLostStatus, isConfirmedStatus, normalizeStatus } = require('../utils/status');
const { isSafeDataKey } = require('../utils/backupNormalizer');
const { sendServerError } = require('../utils/httpError');

const canEmployeeAccessCustomer = (user, customer) => {
  if (!user || user.role !== 'employee') return true;
  const createdById = customer?.createdBy?.userId?._id || customer?.createdBy?.userId;
  if (createdById && String(createdById) === String(user._id)) return true;
  const d = customer?.data instanceof Map ? Object.fromEntries(customer.data) : (customer?.data || {});
  return isSameStaff(d.salesperson, user.name);
};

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

    // Status filter if provided (treat legacy 'Lost Sale' / 'Sale Lost' uniformly with 'Lost')
    if (status && status !== 'all' && status !== 'undefined') {
      const match = isLostStatus(status) ? { $in: LOST_STATUS_VALUES }
        : isConfirmedStatus(status) ? { $in: CONFIRMED_STATUS_VALUES } : status;
      query.$and = [{ $or: [
        { 'data.status': match },
        { 'data.status': { $in: [null, ''] }, status: match },
      ] }];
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
        query.$and = [...(query.$and || []), { $or: query.$or }, employeeFilter];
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
          confirmedOrdersCount: { $sum: { $cond: [{ $in: ['$stage', CONFIRMED_STATUS_VALUES] }, 1, 0] } },
        },
      },
    ];

    const [total, customers, summaryRows] = await Promise.all([
      Customer.countDocuments(query),
      Customer.find(query)
        .select('-auditLog') // loaded on demand by GET /api/customers/:id in CustomerDetailModal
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
    return sendServerError(res, error, 'getCustomers', 'Failed to load customers.');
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
    if (!canEmployeeAccessCustomer(req.user, customer)) {
      return res.status(403).json({ success: false, message: 'Access Denied: You can only view customers assigned to you.' });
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
    return sendServerError(res, error, 'getCustomerById', 'Failed to load customer details.');
  }
};

// Helper to sync Customer Lost Sale state with LostSale collection
const syncCustomerLostSaleStatus = async (customer, mergedData, user) => {
  try {
    const statusVal = customer.status || mergedData.status || '';
    const isLost = isLostStatus(statusVal);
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
          lostReason: mergedData.lostReason || 'Not recorded',
          competitor: mergedData.lostCompetitor || 'Not recorded',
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
    const normalizedCreateStatus = normalizeStatus(rawCreateStatus);
    customerData.status = normalizedCreateStatus;
    if (isConfirmedStatus(normalizedCreateStatus) && !validOrderAmount(customerData.orderValue)) {
      return res.status(400).json({ success: false, message: 'Enter a positive confirmed order amount.' });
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
    return sendServerError(res, error, 'createCustomer', 'Failed to create customer.');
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
    if (!canEmployeeAccessCustomer(req.user, customer)) {
      return res.status(403).json({ success: false, message: 'Access Denied: You can only update customers assigned to you.' });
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
    existingData.status = canonicalStage(existingData.status, customer.status);
    const mergedData = { ...existingData, ...customerData };
    if (isConfirmedStatus(mergedData.status) &&
        (!isConfirmedStatus(existingData.status) || customerData.orderValue !== undefined) &&
        !validOrderAmount(customerData.orderValue)) {
      return res.status(400).json({ success: false, message: 'Enter a positive confirmed order amount.' });
    }

    // Record field-level audit trail for key commercial/ownership changes
    const AUDIT_FIELDS = ['quotationValue', 'orderValue', 'salesperson', 'referrer', 'nextFollowUp'];
    const actorName = req.user?.name || 'Staff';
    customer.$locals.actor = actorName;
    const nowAt = new Date();
    const newEntries = [];
    for (const f of AUDIT_FIELDS) {
      const prevVal = existingData[f] ?? '';
      const nextVal = mergedData[f] ?? '';
      const prevStr = String(prevVal).trim();
      const nextStr = String(nextVal).trim();
      if (prevStr !== nextStr) {
        newEntries.push({ at: nowAt, by: actorName, field: f, from: prevStr, to: nextStr });
      }
    }
    if (newEntries.length > 0) {
      const existingLog = Array.isArray(customer.auditLog) ? customer.auditLog : [];
      customer.auditLog = [...existingLog, ...newEntries].slice(-50);
    }

    customer.data = mergedData;
    customer.markModified('data');

    if (req.body.notes !== undefined) customer.notes = req.body.notes;
    if (customer.status !== 'archived') customer.status = mergedData.status;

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
    return sendServerError(res, error, 'updateCustomer', 'Failed to update customer.');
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
    return sendServerError(res, error, 'deleteCustomer', 'Failed to delete customer.');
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
        lastOrderValue: d.orderValue || 0,
        pastOrdersCount: pastOrders.length,
        status: d.status,
      },
    });
  } catch (error) {
    return sendServerError(res, error, 'lookupCustomerByPhone', 'Failed to look up customer phone.');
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

    // Normalize rows first so we know how many new customerIds must be reserved atomically
    const parsedItems = [];
    let missingCount = 0;
    for (const item of rows) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const customerData = cleanData(item.data ? (item.data instanceof Map ? Object.fromEntries(item.data) : item.data) : item);
      if (customerData.status) {
        customerData.status = normalizeStatus(customerData.status);
      }
      let customerId = item.customerId || customerData.customerId;
      customerId = typeof customerId === 'string' || typeof customerId === 'number' ? String(customerId).trim().slice(0, 40) : '';
      if (!customerId) {
        missingCount += 1;
      } else {
        const numMatch = customerId.match(/(\d+)(?!.*\d)/);
        if (numMatch) {
          const num = parseInt(numMatch[1], 10);
          if (num > maxIdVal) maxIdVal = num;
        }
      }
      parsedItems.push({ item, customerData, customerId });
    }

    // Ensure sequence document exists and is ahead of existing DB records before reserving a block
    let seqDoc = await Sequence.findOneAndUpdate(
      { key: 'customer_id' },
      { $setOnInsert: { key: 'customer_id', prefix: 'CUS-', currentValue: 0, startValue: 1, padding: 6, step: 1 } },
      { new: true, upsert: true }
    );
    if (missingCount > 0) {
      const existingIds = (await Customer.find({}, 'customerId').lean()).map((c) => c.customerId);
      let floor = maxIdVal;
      for (const cid of existingIds) {
        const m = String(cid || '').match(/(\d+)(?!.*\d)/);
        const n = m ? parseInt(m[1], 10) : 0;
        if (n > floor) floor = n;
      }
      if (floor > (seqDoc.currentValue || 0)) {
        await Sequence.updateOne({ key: 'customer_id' }, { $max: { currentValue: floor } });
      }
      seqDoc = await Sequence.findOneAndUpdate(
        { key: 'customer_id' },
        { $inc: { currentValue: missingCount }, $set: { updatedAt: new Date() } },
        { new: true }
      );
    }

    let nextSeqNum = seqDoc.currentValue - missingCount;
    const docsToInsert = [];

    for (const entry of parsedItems) {
      const { item, customerData } = entry;
      let customerId = entry.customerId;
      if (!customerId) {
        nextSeqNum += 1;
        const padded = String(nextSeqNum).padStart(seqDoc.padding || 6, '0');
        customerId = `${seqDoc.prefix || 'CUS-'}${padded}`;
      }

      const rawStatus = customerData.status || item.status;
      if (rawStatus && rawStatus !== 'archived') customerData.status = normalizeStatus(rawStatus);
      docsToInsert.push({
        customerId,
        formVersion: item.formVersion || 1,
        status: rawStatus ? normalizeStatus(rawStatus) : undefined,
        data: customerData,
        notes: item.notes || customerData.notes || 'Imported via Data Hub',
        createdBy: {
          userId: req.user?._id,
          name: req.user?.name || 'Showroom Owner',
          role: req.user?.role || 'owner',
        },
      });
      successCount += 1;
    }

    if (docsToInsert.length > 0) {
      const now = new Date();
      const bulkOps = docsToInsert.map((doc) => {
        const setFields = {
          formVersion: doc.formVersion,
          notes: doc.notes,
          updatedBy: doc.createdBy,
          updatedAt: now,
        };
        if (doc.status) setFields.status = doc.status;
        const dataEntries = Object.entries(doc.data || {}).filter(([k, v]) => isSafeDataKey(k) && v !== undefined);
        for (const [k, v] of dataEntries) {
          setFields[`data.${k}`] = v;
        }
        const setOnInsert = {
          customerId: doc.customerId,
          createdBy: doc.createdBy,
          createdAt: now,
          auditLog: [],
        };
        if (dataEntries.length === 0) setOnInsert.data = {};
        return {
          updateOne: {
            filter: { customerId: doc.customerId },
            update: { $set: setFields, $setOnInsert: setOnInsert },
            upsert: true,
          },
        };
      });

      await Customer.bulkWrite(bulkOps, { ordered: false });

      // Imported rows that are confirmed orders with a referrer earn commission too
      const withReferrer = docsToInsert.filter(
        (doc) => String(doc.data?.referrer || '').trim() && isConfirmedStatus(doc.data?.status || doc.status)
      );
      if (withReferrer.length > 0) {
        const saved = await Customer.find({ customerId: { $in: withReferrer.map((doc) => doc.customerId) } });
        for (const customer of saved) await syncCustomerCommission(customer, customer.data, req.user);
      }

      if (maxIdVal > 0) {
        await Sequence.findOneAndUpdate(
          { key: 'customer_id' },
          { $max: { currentValue: maxIdVal } },
          { upsert: true }
        );
      }
    }

    res.json({
      success: true,
      importedCount: successCount,
      message: `Successfully bulk imported ${successCount} records into CRM database!`,
    });
  } catch (error) {
    return sendServerError(res, error, 'bulkImportCustomers', 'Failed to bulk import customer records.');
  }
};

// @desc Bulk reassign salesperson and/or reschedule nextFollowUp for selected customers
// @route POST /api/customers/bulk-update
const bulkUpdateCustomers = async (req, res) => {
  try {
    const { ids, salesperson, nextFollowUp } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: 'Select at least one customer.' });
    }
    const cleanSales = typeof salesperson === 'string' && salesperson.trim() ? salesperson.trim() : '';
    if (ids.length > 200) {
      return res.status(400).json({ success: false, message: `Selected ${ids.length} customers. Maximum 200 per update. No changes made.` });
    }
    const cleanFollow = typeof nextFollowUp === 'string' ? nextFollowUp.trim() : '';
    if (nextFollowUp != null && nextFollowUp !== '' && !require('../utils/input').isRealDay(cleanFollow)) {
      return res.status(400).json({ success: false, message: 'Choose a valid calendar date (YYYY-MM-DD).' });
    }
    if (!cleanSales && !cleanFollow) {
      return res.status(400).json({ success: false, message: 'Choose a new salesperson or follow-up date.' });
    }

    const safeIds = ids.map((id) => String(id).trim()).filter(Boolean);
    const objIds = safeIds.filter((id) => /^[0-9a-fA-F]{24}$/.test(id));
    const customers = await Customer.find({
      $or: [{ _id: { $in: objIds } }, { customerId: { $in: safeIds } }],
    });

    const actorName = req.user?.name || 'Staff';
    const nowAt = new Date();
    let updatedCount = 0;

    for (const c of customers) {
      const dataObj = c.data instanceof Map ? Object.fromEntries(c.data) : { ...(c.data || {}) };
      const entries = [];
      let changed = false;

      if (cleanSales && String(dataObj.salesperson || '').trim() !== cleanSales) {
        entries.push({ at: nowAt, by: actorName, field: 'salesperson', from: String(dataObj.salesperson || ''), to: cleanSales });
        dataObj.salesperson = cleanSales;
        changed = true;
      }
      if (cleanFollow && String(dataObj.nextFollowUp || '').trim() !== cleanFollow) {
        entries.push({ at: nowAt, by: actorName, field: 'nextFollowUp', from: String(dataObj.nextFollowUp || ''), to: cleanFollow });
        dataObj.nextFollowUp = cleanFollow;
        changed = true;
      }

      if (changed) {
        c.data = dataObj;
        c.markModified('data');
        c.auditLog = [...(Array.isArray(c.auditLog) ? c.auditLog : []), ...entries].slice(-50);
        c.updatedBy = { userId: req.user?._id, name: actorName, role: req.user?.role || 'employee' };
        c.updatedAt = nowAt;
        await c.save();
        updatedCount += 1;
      }
    }

    res.json({
      success: true,
      updatedCount,
      message: `Updated ${updatedCount} customer${updatedCount === 1 ? '' : 's'}.`,
    });
  } catch (error) {
    return sendServerError(res, error, 'bulkUpdateCustomers', 'Failed to update selected customers.');
  }
};

// @desc Find duplicate customers sharing the same 10-digit phone number
// @route GET /api/customers/duplicates
const findDuplicateCustomers = async (req, res) => {
  try {
    const all = await Customer.find({})
      .select('customerId status notes data createdAt updatedAt')
      .sort({ createdAt: 1 })
      .lean();

    const groups = new Map();
    for (const c of all) {
      const d = c.data instanceof Map ? Object.fromEntries(c.data) : c.data || {};
      const digits = String(d.phone || '').replace(/\D/g, '');
      const key = digits.length >= 10 ? digits.slice(-10) : '';
      if (!key) continue;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({
        _id: c._id,
        customerId: c.customerId,
        customerName: d.customerName || 'Unknown',
        phone: d.phone || '',
        status: d.status || c.status || 'New Lead',
        salesperson: d.salesperson || '',
        quotationValue: Number(d.quotationValue || 0),
        orderValue: Number(d.orderValue || 0),
        nextFollowUp: d.nextFollowUp || '',
        siteLocation: d.siteLocation || '',
        notes: c.notes || '',
        createdAt: c.createdAt,
        data: d,
      });
    }

    const duplicates = [];
    for (const [phoneKey, records] of groups.entries()) {
      if (records.length > 1) duplicates.push({ phoneKey, records });
    }
    duplicates.sort((a, b) => b.records.length - a.records.length);

    res.json({ success: true, count: duplicates.length, data: duplicates });
  } catch (error) {
    return sendServerError(res, error, 'findDuplicateCustomers', 'Failed to scan for duplicate customers.');
  }
};

// @desc Merge duplicate customer into primary record (re-links quotations, commissions, lost sales)
// @route POST /api/customers/merge
const mergeCustomers = async (req, res) => {
  try {
    const { primaryId, duplicateId } = req.body || {};
    if (!primaryId || !duplicateId || String(primaryId) === String(duplicateId)) {
      return res.status(400).json({ success: false, message: 'Choose two different customer records to merge.' });
    }
    const queryFor = (id) => ({
      $or: [{ _id: /^[0-9a-fA-F]{24}$/.test(String(id)) ? id : null }, { customerId: String(id) }],
    });

    const [primary, duplicate] = await Promise.all([
      Customer.findOne(queryFor(primaryId)),
      Customer.findOne(queryFor(duplicateId)),
    ]);
    if (!primary || !duplicate) {
      return res.status(404).json({ success: false, message: 'One or both customer records were not found.' });
    }

    const pData = primary.data instanceof Map ? Object.fromEntries(primary.data) : { ...(primary.data || {}) };
    const dData = duplicate.data instanceof Map ? Object.fromEntries(duplicate.data) : { ...(duplicate.data || {}) };
    const mergedData = { ...pData };

    for (const [k, v] of Object.entries(dData)) {
      const pEmpty = mergedData[k] === undefined || mergedData[k] === null || String(mergedData[k]).trim() === '';
      if (pEmpty && v !== undefined && v !== null && String(v).trim() !== '') {
        mergedData[k] = v;
      }
    }
    if ((Number(dData.quotationValue) || 0) > (Number(pData.quotationValue) || 0)) {
      mergedData.quotationValue = Number(dData.quotationValue);
    }
    if ((Number(dData.orderValue) || 0) > (Number(pData.orderValue) || 0)) {
      mergedData.orderValue = Number(dData.orderValue);
    }
    if (dData.nextFollowUp && (!pData.nextFollowUp || dData.nextFollowUp > pData.nextFollowUp)) {
      mergedData.nextFollowUp = dData.nextFollowUp;
    }

    const combinedNotes = [
      String(primary.notes || '').trim(),
      duplicate.notes && String(duplicate.notes).trim()
        ? `[Merged from ${duplicate.customerId}] ${String(duplicate.notes).trim()}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const actorName = req.user?.name || 'Staff';
    primary.data = mergedData;
    primary.markModified('data');
    primary.notes = combinedNotes;
    primary.auditLog = [
      ...(Array.isArray(primary.auditLog) ? primary.auditLog : []),
      { at: new Date(), by: actorName, field: 'merged', from: duplicate.customerId, to: primary.customerId },
    ].slice(-50);
    primary.updatedBy = { userId: req.user?._id, name: actorName, role: req.user?.role || 'employee' };
    primary.updatedAt = new Date();
    await primary.save();

    // Re-link related records cleanly
    try {
      const Quotation = require('../models/Quotation');
      await Quotation.updateMany(
        { $or: [{ customerRef: duplicate._id }, { customerId: duplicate.customerId }] },
        { $set: { customerRef: primary._id, customerId: primary.customerId } }
      );
    } catch (e) {}
    try {
      const Commission = require('../models/Commission');
      const primaryHas = await Commission.exists({ customerRef: primary._id });
      if (!primaryHas) {
        await Commission.updateMany(
          { customerRef: duplicate._id },
          { $set: { customerRef: primary._id, customerId: primary.customerId } }
        );
      } else {
        // Cancel the duplicate's commission so referrer totals never double-count a merged order
        await Commission.updateMany(
          { customerRef: duplicate._id, status: { $ne: 'cancelled' } },
          {
            $set: { status: 'cancelled', cancelReason: `Merged into ${primary.customerId}` },
            $push: {
              history: {
                at: new Date(),
                by: actorName,
                action: 'cancelled',
                note: `Duplicate customer merged into ${primary.customerId}`,
              },
            },
          }
        );
      }
    } catch (e) {}
    try {
      await LostSale.updateMany(
        { $or: [{ customerRef: duplicate._id }, { customerId: duplicate.customerId }] },
        { $set: { customerRef: primary._id, customerId: primary.customerId } }
      );
    } catch (e) {}

    await Customer.deleteOne({ _id: duplicate._id });
    await syncCustomerCommission(primary, mergedData, req.user);

    res.json({
      success: true,
      message: `Merged ${duplicate.customerId} into ${primary.customerId}.`,
      data: primary,
    });
  } catch (error) {
    return sendServerError(res, error, 'mergeCustomers', 'Failed to merge customer records.');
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
  bulkUpdateCustomers,
  findDuplicateCustomers,
  mergeCustomers,
  syncCustomerLostSaleStatus,
};
