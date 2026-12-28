const LostSale = require('../models/LostSale');
const Customer = require('../models/Customer');
const { createWithUniqueId } = require('../utils/idGenerator');
const { syncCustomerCommission, cancelCustomerCommission } = require('../utils/commissionSync');
const { containsRegex } = require('../utils/text');
const { toDateString } = require('../utils/date');
const { isSameStaff, staffNameRegex } = require('../utils/staff');
const { isValidDay, isRealDay, isMonth } = require('../utils/input');
const { buildWinBackSummary, monthRange, yearRange } = require('../utils/winBack');
const { sendServerError } = require('../utils/httpError');

// the date and month filters are put into database searches: only real dates and months are accepted
const badFilterInput = (query) => {
  for (const key of ['startDate', 'endDate']) {
    if (query[key] !== undefined && query[key] !== '' && !isValidDay(query[key])) return 'Enter dates like 2026-09-01.';
  }
  if (query.month !== undefined && query.month !== '' && !isMonth(query.month)) return 'Enter the month like 2026-09.';
  for (const key of ['salesperson', 'search', 'product', 'competitor', 'lostReason', 'status']) {
    if (query[key] !== undefined && typeof query[key] !== 'string') return 'Filters must be plain text.';
  }
  return null;
};

/**
 * Record a new Lost Sale
 */
exports.createLostSale = async (req, res) => {
  try {
    const {
      customerId,
      customerRef,
      customerName,
      customerType,
      requirements,
      phone,
      quoteValue,
      products = ['Tile'],
      salesperson,
      lostReason,
      competitor,
      priceDifference = 0,
      priceDiffPercentage = 0,
      date,
      notes,
    } = req.body;

    if (typeof customerName !== 'string' || !customerName.trim()) {
      return res.status(400).json({ success: false, message: 'Customer name is required' });
    }
    if (quoteValue === undefined || quoteValue === null || quoteValue === '' || !Number.isFinite(Number(quoteValue)) || Number(quoteValue) < 0 || Number(quoteValue) > 1e10) {
      return res.status(400).json({ success: false, message: 'Valid quote value is required' });
    }
    if (typeof salesperson !== 'string' || !salesperson.trim()) {
      return res.status(400).json({ success: false, message: 'Salesperson name is required' });
    }
    if (typeof lostReason !== 'string' || !lostReason.trim()) {
      return res.status(400).json({ success: false, message: 'Lost reason is required' });
    }

    for (const [label, value] of [['Customer type', customerType], ['Phone', phone], ['Competitor', competitor], ['Notes', notes], ['Customer id', customerId]]) {
      if (value !== undefined && value !== null && typeof value !== 'string') {
        return res.status(400).json({ success: false, message: `${label} must be text` });
      }
    }
    for (const [label, value] of [['Price difference', priceDifference], ['Price difference %', priceDiffPercentage]]) {
      if (value !== undefined && value !== null && value !== '' && (!Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > 1e10)) {
        return res.status(400).json({ success: false, message: `${label} must be a number from 0 upwards` });
      }
    }
    if (date !== undefined && date !== null && date !== '' && !require('../utils/input').isValidDay(date)) {
      return res.status(400).json({ success: false, message: 'Enter a valid date such as 2026-09-01' });
    }

    const targetDate = date ? new Date(date) : new Date();
    const dateString = toDateString(date ? (typeof date === 'string' ? date.trim() : targetDate) : targetDate);

    // Calculate percentage if not provided but difference is given
    let calculatedPercent = Number(priceDiffPercentage) || 0;
    const numQuoteVal = Number(quoteValue) || 0;
    const numPriceDiff = Number(priceDifference) || 0;

    if (!calculatedPercent && numQuoteVal > 0 && numPriceDiff > 0) {
      calculatedPercent = Number(((numPriceDiff / numQuoteVal) * 100).toFixed(1));
    }

    // Resolve customerType and requirements from Customer collection if not passed explicitly
    let resolvedCustomerType = customerType ? String(customerType).trim() : null;
    let resolvedRequirements = Array.isArray(requirements) && requirements.length > 0 ? requirements : null;

    if ((!resolvedCustomerType || !resolvedRequirements) && (customerId || customerRef)) {
      try {
        const query = customerRef ? { _id: customerRef } : { customerId };
        const cDoc = await Customer.findOne(query).lean();
        if (cDoc) {
          const cData = cDoc.data instanceof Map ? Object.fromEntries(cDoc.data) : (cDoc.data || {});
          if (!resolvedCustomerType) {
            resolvedCustomerType = cDoc.customerType || cData.customerType || 'Direct Client';
          }
          if (!resolvedRequirements) {
            const reqVal = cDoc.requirements || cData.requirements || cData.requirement || cData.productRequirement;
            if (Array.isArray(reqVal) && reqVal.length > 0) resolvedRequirements = reqVal;
            else if (typeof reqVal === 'string' && reqVal.trim()) resolvedRequirements = reqVal.split(',').map((s) => s.trim()).filter(Boolean);
          }
        }
      } catch (err) {
        console.warn('Auto-resolving customer data for lost sale failed:', err.message);
      }
    }

    const details = {
      customerId: customerId ? customerId.trim() : undefined,
      customerRef: customerRef || undefined,
      customerName: customerName.trim(),
      customerType: resolvedCustomerType || 'Direct Client',
      requirements: resolvedRequirements || (Array.isArray(products) && products.length > 0 ? products : ['Tile']),
      phone: phone ? phone.trim() : undefined,
      quoteValue: numQuoteVal,
      products: Array.isArray(products) && products.length > 0 ? products : ['Tile'],
      salesperson: salesperson.trim(),
      lostReason: lostReason.trim(),
      competitor: competitor ? competitor.trim() : 'Unknown / Local Dealer',
      priceDifference: numPriceDiff,
      priceDiffPercentage: calculatedPercent,
      date: targetDate,
      dateString,
      notes: notes ? notes.trim() : '',
      status: 'lost',
    };

    // Marking the customer "Lost" (from a follow-up or the edit form) may already have created a basic entry for
    // them. Fill that one in with these details instead of counting the same lost deal twice.
    const links = [];
    if (details.customerRef) links.push({ customerRef: details.customerRef });
    if (details.customerId) links.push({ customerId: details.customerId });
    let newLostSale = links.length ? await LostSale.findOne({ status: 'lost', $or: links }) : null;
    if (newLostSale) {
      Object.entries(details).forEach(([key, value]) => {
        if (value !== undefined) newLostSale.set(key, value);
      });
    } else {
      newLostSale = new LostSale({
        ...details,
        createdBy: {
          userId: req.user?._id,
          name: req.user?.name || salesperson,
          role: req.user?.role || 'employee',
        },
      });
    }

    await newLostSale.save();

    // If customerId or customerRef is provided, update customer status to 'Lost' in Customer collection
    // (an internal id is only searched when the text really is one: "CUS-000004" would make the whole search fail)
    const isInternalId = (value) => /^[0-9a-fA-F]{24}$/.test(String(value));
    const queryConditions = [];
    if (customerRef && isInternalId(customerRef)) queryConditions.push({ _id: customerRef });
    if (customerId) {
      queryConditions.push({ customerId: customerId });
      if (isInternalId(customerId)) queryConditions.push({ _id: customerId });
    }
    if (queryConditions.length > 0) {
      try {
        const customer = await Customer.findOne({ $or: queryConditions });
        if (customer) {
          customer.status = 'Lost';
          const currentData = customer.data instanceof Map ? Object.fromEntries(customer.data) : (customer.data || {});
          currentData.status = 'Lost';
          currentData.lostReason = lostReason.trim();
          currentData.lostCompetitor = competitor ? competitor.trim() : '';
          currentData.lostDate = dateString;
          currentData.lastReason = `Lost Deal to ${competitor || 'competitor'}: ${lostReason.trim()}`;

          customer.data = currentData;
          customer.markModified('data');
          customer.$locals.actor = req.user.name;
          await customer.save();
          await syncCustomerCommission(customer, currentData, req.user);
        }
      } catch (err) {
        console.warn('Could not sync status to Customer document:', err.message);
      }
    }

    res.status(201).json({
      success: true,
      message: `Lost sale record for ${customerName} logged successfully`,
      data: newLostSale,
    });
  } catch (error) {
    return sendServerError(res, error, 'createLostSale', 'Failed to record lost sale.');
  }
};

/**
 * Get Lost Sales List with search, filtering, and pagination
 */
exports.getLostSalesList = async (req, res) => {
  try {
    const {
      search,
      month,
      startDate,
      endDate,
      product,
      competitor,
      lostReason,
      salesperson,
      status,
      limit = 50,
      page = 1,
    } = req.query;

    const filterProblem = badFilterInput(req.query);
    if (filterProblem) {
      return res.status(400).json({ success: false, message: filterProblem });
    }
    const query = {};

    // Date / Month filter
    if (month) {
      query.dateString = { $regex: `^${month}` };
    } else if (startDate && endDate) {
      query.dateString = { $gte: startDate, $lte: endDate };
    }

    // Specific filters
    if (product && product !== 'all') {
      query.products = product;
    }
    if (competitor && competitor !== 'all') {
      query.competitor = competitor;
    }
    if (lostReason && lostReason !== 'all') {
      query.lostReason = lostReason;
    }
    
    // Role-based salesperson scoping (whole name, ignoring "(role)" suffixes)
    if (req.user && req.user.role === 'employee') {
      query.salesperson = staffNameRegex(req.user.name);
    } else if (salesperson && salesperson !== 'all') {
      query.salesperson = staffNameRegex(salesperson);
    }

    if (status && status !== 'all') {
      query.status = status;
    }

    // Search query (customerName, phone, customerId, competitor, notes)
    if (search && search.trim()) {
      const regex = containsRegex(search);
      query.$or = [
        { customerName: regex },
        { phone: regex },
        { customerId: regex },
        { competitor: regex },
        { lostReason: regex },
        { notes: regex },
      ];
    }

    const skip = (Number(page) - 1) * Number(limit);
    const [rawRecords, total] = await Promise.all([
      LostSale.find(query)
        .populate('customerRef', 'customerType requirements data')
        .sort({ date: -1, createdAt: -1 })
        .skip(skip)
        .limit(Number(limit))
        .lean(),
      LostSale.countDocuments(query),
    ]);

    // Gather customerIds needing backfilled customerType or requirements
    const missingCustomerIds = rawRecords
      .filter((r) => (!r.customerType || r.customerType === 'Direct Client' || !r.requirements || r.requirements.length === 0) && r.customerId)
      .map((r) => r.customerId);

    let customerMap = {};
    if (missingCustomerIds.length > 0) {
      try {
        const matchedCustomers = await Customer.find({ customerId: { $in: missingCustomerIds } }).lean();
        matchedCustomers.forEach((c) => {
          const d = c.data instanceof Map ? Object.fromEntries(c.data) : (c.data || {});
          customerMap[c.customerId] = {
            customerType: c.customerType || d.customerType || 'Direct Client',
            requirements: c.requirements || d.requirements || d.requirement || d.productRequirement || [],
          };
        });
      } catch (e) {
        console.warn('Could not batch lookup customers for lost sales list:', e.message);
      }
    }

    const records = rawRecords.map((r) => {
      const cData = r.customerId ? customerMap[r.customerId] : null;
      const refData = r.customerRef && typeof r.customerRef === 'object' ? r.customerRef : null;
      const refMapData = refData && refData.data instanceof Map ? Object.fromEntries(refData.data) : (refData?.data || {});

      const finalCustomerType =
        (r.customerType && r.customerType !== 'Direct Client' && r.customerType !== '-')
          ? r.customerType
          : refData?.customerType || refMapData?.customerType || cData?.customerType || r.customerType || 'Direct Client';

      let finalReq = r.requirements;
      if (!finalReq || !Array.isArray(finalReq) || finalReq.length === 0) {
        finalReq = (Array.isArray(r.products) && r.products.length > 0) ? r.products : [];
      }
      if (finalReq.length === 0) {
        const reqFromRef = refData?.requirements || refMapData?.requirements || refMapData?.requirement || cData?.requirements;
        if (Array.isArray(reqFromRef) && reqFromRef.length > 0) finalReq = reqFromRef;
        else if (typeof reqFromRef === 'string' && reqFromRef.trim()) finalReq = reqFromRef.split(',').map((s) => s.trim()).filter(Boolean);
      }
      if (finalReq.length === 0) finalReq = ['Tile'];

      return {
        ...r,
        customerType: finalCustomerType,
        requirements: finalReq,
        requirement: finalReq.join(', '),
      };
    });

    res.status(200).json({
      success: true,
      data: records,
      total,
      page: Number(page),
      limit: Number(limit),
      totalPages: Math.ceil(total / Number(limit)) || 1,
    });
  } catch (error) {
    return sendServerError(res, error, 'getLostSalesList', 'Failed to fetch lost sales list.');
  }
};

/**
 * Get Lost Sales Analytics & Competitor Intelligence
 */
exports.getLostSalesAnalytics = async (req, res) => {
  try {
    const { month, startDate, endDate, salesperson } = req.query;
    const filterProblem = badFilterInput(req.query);
    if (filterProblem) {
      return res.status(400).json({ success: false, message: filterProblem });
    }
    // deals that were won back are no longer lost
    const query = { status: { $ne: 'win_back' } };

    const targetMonth = month || toDateString(new Date()).substring(0, 7);

    if (startDate && endDate) {
      query.dateString = { $gte: startDate, $lte: endDate };
    } else if (targetMonth) {
      query.dateString = { $regex: `^${targetMonth}` };
    }

    // a salesperson sees their own lost deals only (the list works the same way)
    if (req.user && req.user.role === 'employee') {
      query.salesperson = staffNameRegex(req.user.name);
    } else if (salesperson && salesperson !== 'all') {
      query.salesperson = staffNameRegex(salesperson);
    }

    const allLostSales = await LostSale.find(query);

    let totalLostValue = 0;
    let totalPriceDifference = 0;
    let priceDiffCount = 0;

    const reasonMap = {};
    const competitorMap = {};
    const productMap = {
      Tile: { count: 0, value: 0 },
      Sanitary: { count: 0, value: 0 },
      CP: { count: 0, value: 0 },
      Adhesive: { count: 0, value: 0 },
      Other: { count: 0, value: 0 },
    };
    const staffLostMap = {};

    allLostSales.forEach((sale) => {
      const qVal = Number(sale.quoteValue) || 0;
      const pDiff = Number(sale.priceDifference) || 0;

      totalLostValue += qVal;

      if (pDiff > 0) {
        totalPriceDifference += pDiff;
        priceDiffCount += 1;
      }

      // 1. Lost Reasons breakdown
      const r = sale.lostReason || 'Other / Unknown';
      if (!reasonMap[r]) {
        reasonMap[r] = { reason: r, count: 0, totalValue: 0 };
      }
      reasonMap[r].count += 1;
      reasonMap[r].totalValue += qVal;

      // 2. Competitors breakdown
      const comp = sale.competitor || 'Unknown Dealer';
      if (!competitorMap[comp]) {
        competitorMap[comp] = { competitor: comp, count: 0, totalValue: 0 };
      }
      competitorMap[comp].count += 1;
      competitorMap[comp].totalValue += qVal;

      // 3. Products breakdown
      (sale.products || ['Tile']).forEach((prod) => {
        const key = productMap[prod] ? prod : 'Other';
        productMap[key].count += 1;
        productMap[key].value += qVal;
      });

      // 4. Staff breakdown
      const sName = sale.salesperson || 'Showroom Staff';
      if (!staffLostMap[sName]) {
        staffLostMap[sName] = { salesperson: sName, count: 0, totalValue: 0 };
      }
      staffLostMap[sName].count += 1;
      staffLostMap[sName].totalValue += qVal;
    });

    const totalDeals = allLostSales.length;

    // Format Reason rankings with percentages
    const reasonsBreakdown = Object.values(reasonMap)
      .map((item) => ({
        ...item,
        percentage: totalDeals > 0 ? Number(((item.count / totalDeals) * 100).toFixed(1)) : 0,
        valuePercentage: totalLostValue > 0 ? Number(((item.totalValue / totalLostValue) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    // Format Competitor Leaderboard
    const competitorLeaderboard = Object.values(competitorMap)
      .map((item) => ({
        ...item,
        percentage: totalDeals > 0 ? Number(((item.count / totalDeals) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.totalValue - a.totalValue);

    // Format Product Breakdown
    const productBreakdown = Object.entries(productMap).map(([product, data]) => ({
      product,
      count: data.count,
      value: data.value,
      percentage: totalDeals > 0 ? Number(((data.count / totalDeals) * 100).toFixed(1)) : 0,
    }));

    const averagePriceDifference = priceDiffCount > 0 ? Math.round(totalPriceDifference / priceDiffCount) : 0;
    const avgLostDealValue = totalDeals > 0 ? Math.round(totalLostValue / totalDeals) : 0;

    res.status(200).json({
      success: true,
      data: {
        month: targetMonth,
        totalLostDeals: totalDeals,
        totalLostValue,
        averagePriceDifference,
        avgLostDealValue,
        reasonsBreakdown,
        competitorLeaderboard,
        productBreakdown,
        staffBreakdown: Object.values(staffLostMap).sort((a, b) => b.totalValue - a.totalValue),
      },
    });
  } catch (error) {
    return sendServerError(res, error, 'getLostSalesAnalytics', 'Failed to generate lost sales analytics.');
  }
};

/**
 * Update a Lost Sale record & handles pipeline status updates
 */
exports.updateLostSale = async (req, res) => {
  try {
    const { id } = req.params;
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};

    // only the details people edit can change here (not the status, who recorded it, or anything internal)
    const EDITABLE = ['customerName', 'customerType', 'requirements', 'phone', 'quoteValue', 'products', 'salesperson', 'lostReason', 'competitor', 'priceDifference', 'priceDiffPercentage', 'date', 'notes'];
    const updates = {};
    for (const key of EDITABLE) {
      if (body[key] !== undefined) updates[key] = body[key];
    }
    const statusInput = body.pipelineStatus || body.customerStatus || body.status;

    const refuse = (message) => res.status(400).json({ success: false, message });
    for (const key of ['customerName', 'customerType', 'phone', 'salesperson', 'lostReason', 'competitor', 'notes']) {
      if (updates[key] !== undefined && (typeof updates[key] !== 'string' || updates[key].length > 2000)) return refuse(`${key} must be text`);
    }
    for (const key of ['customerName', 'salesperson', 'lostReason']) {
      if (updates[key] !== undefined && !updates[key].trim()) return refuse(`${key} cannot be empty`);
    }
    for (const key of ['requirements', 'products']) {
      if (updates[key] !== undefined && (!Array.isArray(updates[key]) || updates[key].length > 50 || updates[key].some((v) => typeof v !== 'string' || v.length > 100))) return refuse(`${key} must be a short list of text`);
    }
    for (const key of ['quoteValue', 'priceDifference', 'priceDiffPercentage']) {
      if (updates[key] !== undefined) {
        const n = Number(updates[key]);
        if (updates[key] === '' || !Number.isFinite(n) || n < 0 || n > 1e10) return refuse(`${key} must be a number from 0 upwards`);
        updates[key] = n;
      }
    }
    if (updates.date !== undefined) {
      if (!require('../utils/input').isValidDay(updates.date)) return refuse('Enter a valid date such as 2026-09-01');
      updates.dateString = toDateString(updates.date);
    }

    const lostSale = await LostSale.findById(id);
    if (!lostSale) {
      return res.status(404).json({ success: false, message: 'Lost sale record not found' });
    }
    if (req.user?.role === 'employee' && !isSameStaff(lostSale.salesperson, req.user.name)) {
      return res.status(403).json({ success: false, message: 'You can only change your own lost-sale records.' });
    }

    const { resolveStage, isConfirmedStatus, validOrderAmount } = require('../utils/status');
    const newStatus = statusInput && resolveStage(statusInput);
    if (statusInput && !newStatus) return refuse('Choose a valid pipeline stage.');
    if (isConfirmedStatus(newStatus) && !validOrderAmount(body.orderValue)) {
      return refuse('Enter a positive confirmed order amount.');
    }

    // Check if pipeline status is changed to something OTHER than Lost
    if (newStatus && !String(newStatus).toLowerCase().includes('lost')) {
      const todayStr = toDateString(new Date());
      // Find linked customer record
      const cQuery = {
        $or: [
          ...(lostSale.customerRef ? [{ _id: lostSale.customerRef }] : []),
          ...(lostSale.customerId ? [{ customerId: lostSale.customerId }] : []),
          ...(!lostSale.customerRef && !lostSale.customerId && lostSale.phone ? [{ 'data.phone': lostSale.phone }] : []),
        ],
      };

      let customerDoc = null;
      if (cQuery.$or.length > 0) {
        customerDoc = await Customer.findOne(cQuery);
      }

      if (customerDoc) {
        customerDoc.status = newStatus;
        const cData = customerDoc.data instanceof Map ? Object.fromEntries(customerDoc.data) : (customerDoc.data || {});
        cData.status = newStatus;
        if (isConfirmedStatus(newStatus)) cData.orderValue = Number(body.orderValue);
        if (updates.customerName) cData.customerName = updates.customerName.trim();
        if (updates.phone) cData.phone = updates.phone.trim();
        if (updates.salesperson) cData.salesperson = updates.salesperson.trim();
        if (updates.quoteValue !== undefined) cData.quotationValue = Number(updates.quoteValue);
        if (!cData.nextFollowUp) cData.nextFollowUp = todayStr;
        customerDoc.data = cData;
        customerDoc.markModified('data');
        customerDoc.$locals.actor = req.user.name;
        await customerDoc.save();
        await syncCustomerCommission(customerDoc, cData, req.user);
      } else {
        // Create customer record if missing so it reflects in the target section
        await createWithUniqueId((customerId) => Customer.create({
          customerId,
          status: newStatus,
          notes: updates.notes || lostSale.notes || '',
          data: {
            customerName: updates.customerName || lostSale.customerName,
            phone: updates.phone || lostSale.phone || '',
            customerType: updates.customerType || lostSale.customerType || 'Building Owner',
            requirement: updates.products || lostSale.products || ['Tiles'],
            quotationValue: updates.quoteValue !== undefined ? Number(updates.quoteValue) : (lostSale.quoteValue || 0),
            salesperson: updates.salesperson || lostSale.salesperson || 'Showroom Staff',
            status: newStatus,
            ...(isConfirmedStatus(newStatus) ? { orderValue: Number(body.orderValue) } : {}),
            nextFollowUp: todayStr,
          },
          createdBy: {
            userId: req.user?._id,
            name: req.user?.name || updates.salesperson || 'Showroom Staff',
            role: req.user?.role || 'employee',
          },
        }));
      }

      // Delete LostSale record so it moves out of Lost Sales section to the target pipeline section
      await LostSale.findByIdAndDelete(id);

      return res.status(200).json({
        success: true,
        moved: true,
        message: `Customer moved from Lost Sales to ${newStatus} section and reflected in Follow-up`,
        data: { _id: id, status: newStatus },
      });
    }

    // Normal Lost Sale record update
    const updatedRecord = await LostSale.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true, runValidators: true }
    );

    // Sync changes to Customer document if linked
    if (updatedRecord && (updatedRecord.customerId || updatedRecord.customerRef || updatedRecord.phone)) {
      try {
        const cQuery = {
          $or: [
            ...(updatedRecord.customerRef ? [{ _id: updatedRecord.customerRef }] : []),
            ...(updatedRecord.customerId ? [{ customerId: updatedRecord.customerId }] : []),
            ...(updatedRecord.phone ? [{ 'data.phone': updatedRecord.phone }, { phone: updatedRecord.phone }] : []),
          ],
        };
        if (cQuery.$or.length > 0) {
          const cDoc = await Customer.findOne(cQuery);
          if (cDoc) {
            const cData = cDoc.data instanceof Map ? Object.fromEntries(cDoc.data) : (cDoc.data || {});
            if (updates.customerName) cData.customerName = updates.customerName.trim();
            if (updates.phone) cData.phone = updates.phone.trim();
            if (updates.salesperson) cData.salesperson = updates.salesperson.trim();
            if (updates.quoteValue !== undefined) cData.quotationValue = Number(updates.quoteValue);
            cDoc.data = cData;
            cDoc.markModified('data');
            await cDoc.save();
          }
        }
      } catch (err) {
        console.warn('Sync back to Customer doc failed:', err.message);
      }
    }

    res.status(200).json({
      success: true,
      message: 'Lost sale record updated successfully',
      data: updatedRecord,
    });
  } catch (error) {
    return sendServerError(res, error, 'updateLostSale', 'Failed to update lost sale record.');
  }
};

/**
 * Delete a Lost Sale record
 */
exports.deleteLostSale = async (req, res) => {
  try {
    const { id } = req.params;

    if (req.user && req.user.role === 'employee') {
      return res.status(403).json({
        success: false,
        message: 'Access Denied: Employees are not permitted to delete lost sales records.',
      });
    }

    const deleted = await LostSale.findByIdAndDelete(id);

    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Lost sale record not found' });
    }

    res.status(200).json({
      success: true,
      message: 'Lost sale record removed',
    });
  } catch (error) {
    return sendServerError(res, error, 'deleteLostSale', 'Failed to delete lost sale record.');
  }
};

/**
 * Reopen / Mark Deal as Win-Back Opportunity
 * Keeps the lost-sale record (status 'win_back') so the win-back rate can be measured,
 * moves the customer back into negotiation and schedules the follow-up task.
 */
exports.reopenLostSale = async (req, res) => {
  try {
    const { id } = req.params;
    const body = req.body || {};
    const winBackNotes = typeof body.winBackNotes === 'string' ? body.winBackNotes.trim() : '';
    const strategy = ['match', 'halfway', 'hold', 'custom'].includes(body.strategy) ? body.strategy : null;

    const lostSale = await LostSale.findById(id);
    if (!lostSale) {
      return res.status(404).json({ success: false, message: 'Lost sale record not found' });
    }
    if (req.user?.role === 'employee' && !isSameStaff(lostSale.salesperson, req.user.name)) {
      return res.status(403).json({ success: false, message: 'You can only reopen your own lost-sale records.' });
    }
    if (lostSale.status === 'win_back') {
      return res.status(409).json({ success: false, message: 'This deal has already been reopened as a win-back.' });
    }

    const todayStr = toDateString(new Date());
    const quote = Number(lostSale.quoteValue) || 0;

    // follow-up task date: today unless a valid day is given
    let followUpDate = todayStr;
    if (body.followUpDate !== undefined && body.followUpDate !== null && body.followUpDate !== '') {
      if (typeof body.followUpDate !== 'string' || !isRealDay(body.followUpDate)) {
        return res.status(400).json({ success: false, message: 'Enter the follow-up date like 2026-09-01.' });
      }
      followUpDate = body.followUpDate;
    }

    // counter offer
    let offer = null;
    if (strategy) {
      const raw = strategy === 'hold' && (body.counterValue === undefined || body.counterValue === '') ? quote : Number(body.counterValue);
      if (!Number.isFinite(raw) || raw < 0 || raw > quote) {
        return res.status(400).json({ success: false, message: 'The counter offer must be a number between 0 and the original quote.' });
      }
      const discountAmount = Math.max(quote - raw, 0);
      offer = {
        strategy,
        counterValue: raw,
        discountAmount,
        discountPct: quote > 0 ? Math.round((discountAmount / quote) * 10000) / 100 : 0,
      };
    }

    const offerLine = offer
      ? (offer.discountAmount > 0
        ? `Counter offer ₹${offer.counterValue.toLocaleString('en-IN')} (₹${offer.discountAmount.toLocaleString('en-IN')} / ${offer.discountPct}% off)`
        : 'Holding the quoted price with added value')
      : '';
    const noteText = [offerLine, winBackNotes].filter(Boolean).join(' - ') || 'Reopened opportunity';

    lostSale.status = 'win_back';
    lostSale.winBackDate = new Date();
    lostSale.winBackFollowUp = followUpDate;
    if (winBackNotes) {
      lostSale.winBackNotes = winBackNotes;
      const dateTag = new Date().toLocaleDateString('en-IN');
      lostSale.notes = `${lostSale.notes ? lostSale.notes + '\n' : ''}[Win-Back Reopened ${dateTag}]: ${winBackNotes}`;
    }
    if (offer) lostSale.winBackOffer = offer;

    // Reopen in Customer collection if linked (match by customerRef, customerId, or phone)
    const cQuery = {
      $or: [
        ...(lostSale.customerRef ? [{ _id: lostSale.customerRef }] : []),
        ...(lostSale.customerId ? [{ customerId: lostSale.customerId }] : []),
        ...(lostSale.phone ? [{ 'data.phone': lostSale.phone }, { phone: lostSale.phone }] : []),
      ],
    };

    let linkedCustomer = null;
    if (cQuery.$or.length > 0) {
      try {
        linkedCustomer = await Customer.findOne(cQuery);
      } catch (err) {
        console.warn('Could not lookup Customer in reopenLostSale:', err.message);
      }
    }

    const winBackFields = {
      status: 'Negotiation & Follow-up',
      leadTemperature: 'Hot',
      nextFollowUp: followUpDate,
      lastReason: `Win-Back Reopened: ${noteText}`,
      winBackNotes,
    };
    if (offer) winBackFields.quotationValue = offer.counterValue;

    if (linkedCustomer) {
      linkedCustomer.status = 'Negotiation & Follow-up';
      const currentData = linkedCustomer.data instanceof Map ? Object.fromEntries(linkedCustomer.data) : (linkedCustomer.data || {});
      Object.assign(currentData, winBackFields);
      currentData.discussionNotes = `${currentData.discussionNotes ? currentData.discussionNotes + '\n' : ''}[Win-Back ${todayStr}]: ${noteText}`;

      linkedCustomer.data = currentData;
      linkedCustomer.markModified('data');
      await linkedCustomer.save();
      await syncCustomerCommission(linkedCustomer, currentData, req.user);
      lostSale.customerRef = linkedCustomer._id;
      if (!lostSale.customerId) lostSale.customerId = linkedCustomer.customerId;
    } else {
      // If customer doesn't exist in Customer collection, create one so it appears in Leads and Follow-up sections
      try {
        const newCustomer = await createWithUniqueId((customerId) => Customer.create({
          customerId,
          status: 'Negotiation & Follow-up',
          notes: `[Win-Back Reopened]: ${noteText}`,
          data: {
            customerName: lostSale.customerName,
            phone: lostSale.phone || '',
            customerType: lostSale.customerType || 'Building Owner',
            requirement: lostSale.products || lostSale.requirements || ['Tiles'],
            quotationValue: quote,
            salesperson: lostSale.salesperson || 'Showroom Staff',
            ...winBackFields,
            discussionNotes: `[Win-Back ${todayStr}]: ${noteText}`,
          },
          createdBy: {
            userId: req.user?._id,
            name: req.user?.name || lostSale.salesperson || 'Showroom Staff',
            role: req.user?.role || 'employee',
          },
        }));
        lostSale.customerId = newCustomer.customerId;
        lostSale.customerRef = newCustomer._id;
      } catch (createErr) {
        console.warn('Auto-creating customer record for reopened lost sale failed:', createErr.message);
      }
    }

    await lostSale.save();

    res.status(200).json({
      success: true,
      moved: true,
      message: `Deal for ${lostSale.customerName} has been reopened & a follow-up is scheduled for ${followUpDate}.`,
      data: {
        _id: id,
        customerName: lostSale.customerName,
        status: 'Negotiation & Follow-up',
        followUpDate,
        offer,
      },
    });
  } catch (error) {
    return sendServerError(res, error, 'reopenLostSale', 'Failed to reopen deal.');
  }
};

/**
 * Win-back performance: how many reopened deals turned into orders
 */
exports.getWinBackSummary = async (req, res) => {
  try {
    const { month, year } = req.query;
    if (month !== undefined && month !== '' && !isMonth(month)) {
      return res.status(400).json({ success: false, message: 'Enter the month like 2026-09.' });
    }
    if (year !== undefined && year !== '' && !/^\d{4}$/.test(String(year))) {
      return res.status(400).json({ success: false, message: 'Enter the year like 2026.' });
    }
    const range = year ? yearRange(year) : monthRange(month || toDateString(new Date()).substring(0, 7));
    const salesperson = req.user && req.user.role === 'employee' ? req.user.name : undefined;
    const summary = await buildWinBackSummary({ ...range, salesperson });
    res.status(200).json({ success: true, data: summary });
  } catch (error) {
    return sendServerError(res, error, 'getWinBackSummary', 'Failed to compute win-back summary.');
  }
};
