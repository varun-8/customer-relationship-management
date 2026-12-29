const { shiftScope } = require('../utils/shifts');
const DailyKPI = require('../models/DailyKPI');
const Customer = require('../models/Customer');
const { toDateString } = require('../utils/date');
const { isSameStaff, normalizeStaff } = require('../utils/staff');
const { sendServerError } = require('../utils/httpError');

/**
 * Helper: Extract Customer fields safely whether Map or Object
 */
const extractCustomerData = (customerDoc) => {
  const c = customerDoc.toObject ? customerDoc.toObject() : customerDoc;
  const d = c.data instanceof Map ? Object.fromEntries(c.data) : (c.data || {});
  return {
    _id: c._id,
    customerId: c.customerId,
    customerName: d.customerName || 'Unnamed Customer',
    phone: d.phone || '',
    customerType: d.customerType || 'Building Owner',
    status: d.status || 'New Lead',
    leadSource: d.leadSource || 'Walk-in',
    salesperson: d.salesperson || (c.createdBy?.name || 'Showroom Staff'),
    entryDate: d.entryDate || (c.createdAt ? toDateString(c.createdAt) : toDateString(new Date())),
    quotationValue: Number(d.quotationValue) || Number(d.orderValue) || Number(d.tileBudget) || 0,
    quotedValue: Number(d.quotationValue) || 0, // an actual quotation (a tile budget is not one)
    quotationDate: typeof d.quotationDate === 'string' ? d.quotationDate.slice(0, 10) : '',
    orderDate: typeof d.orderDate === 'string' ? d.orderDate.slice(0, 10) : '',
    orderValue: Number(d.orderValue) || 0,
    requirement: d.requirement || '',
    approxQuantity: d.approxQuantity || '',
    sanitaryRequirement: d.sanitaryRequirement || '',
    adhesiveRequirement: d.adhesiveRequirement || '',
    crossSell: d.crossSell || '',
    followUpCount: Number(d.followUpCount) || 0,
    lastFollowUp: d.lastFollowUp || '',
    nextFollowUp: d.nextFollowUp || '',
    lastReason: d.lastReason || '',
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
};

/**
 * Helper: Automatically compute KPI metrics from CRM Customers for a given date
 */
const calculateCrmKpiForDate = async (targetDateStr, staffFilter = null, scope = null) => {
  const allCustomers = await Customer.find({ status: { $ne: 'archived' } })
    .select('customerId data status createdAt updatedAt')
    .lean();

  const matched = [];
  allCustomers.forEach((doc) => {
    const cust = extractCustomerData(doc);
    const createdToday = cust.entryDate === targetDateStr;
    const updatedToday = toDateString(cust.updatedAt) === targetDateStr;
    const lastFollowUpToday = cust.lastFollowUp && toDateString(cust.lastFollowUp) === targetDateStr;

    const orderToday = cust.status === 'Order Confirmed' && (cust.orderDate || cust.entryDate) === targetDateStr;

    const isDateMatch = createdToday || updatedToday || lastFollowUpToday || orderToday;
    const isStaffMatch = !staffFilter || staffFilter === 'all' || isSameStaff(cust.salesperson, staffFilter);

    if (isDateMatch && isStaffMatch) {
      matched.push({
        ...cust,
        createdToday,
        updatedToday,
        lastFollowUpToday,
        orderToday,
      });
    }
  });

  let visits = 0;
  let quotes = 0;
  let orders = 0;
  let salesValue = 0;
  let oldCustomersCount = 0;
  let engineerCallsCount = 0;
  let followUpsCount = 0;
  const crossSellItems = new Set();

  const uncovered = matched.filter(c => !scope?.covers(targetDateStr, c.salesperson));
  uncovered.forEach((c) => {
    // 1. Walk-ins: Customers entered on target date
    if (c.createdToday) {
      visits += 1;
    }

    // 2. Quotations given today: quoted that day (or entered that day with a quotation). An old quotation that
    //    someone edited today is not a new quotation, and a tile budget is not a quotation.
    const quotedStage = c.status === 'Quotation' || c.status === 'Negotiation' || c.quotedValue > 0;
    const quotedToday = c.quotationDate ? c.quotationDate === targetDateStr : c.createdToday;
    if (quotedStage && quotedToday) {
      quotes += 1;
    }

    // 3. Orders closed & Closed Revenue: on the day the order was confirmed. (Records from before the confirmation
    //    date was kept count once on the visit date.)
    if (c.orderToday) {
      orders += 1;
      salesValue += (c.orderValue || 0);
    }

    // 4. Repeat / Old Customers
    if (c.leadSource === 'Existing Customer' || c.customerType === 'Existing Customer') {
      oldCustomersCount += 1;
    }

    // 5. Engineer / Architect Interactions
    if (c.leadSource === 'Engineer' || c.leadSource === 'Architect' || c.customerType === 'Architect' || c.customerType === 'Mason') {
      engineerCallsCount += 1;
    }

    // 6. Cross-sell items
    if (Array.isArray(c.crossSell)) {
      c.crossSell.forEach((item) => crossSellItems.add(item));
    } else if (typeof c.crossSell === 'string' && c.crossSell) {
      c.crossSell.split(',').forEach((item) => crossSellItems.add(item.trim()));
    }

    // 7. Follow-ups recorded: one for each lead followed up (or first contacted) today, not its lifetime total
    if (c.lastFollowUpToday || c.createdToday) {
      followUpsCount += 1;
    }
  });

  const finalVisits = visits;
  const converted = uncovered.filter((c) => c.createdToday && c.status === 'Order Confirmed').length;
  const conversionRate = finalVisits > 0 ? Number(((converted / finalVisits) * 100).toFixed(1)) : 0;
  const quoteRate = finalVisits > 0 ? Number(((quotes / finalVisits) * 100).toFixed(1)) : 0;

  return {
    date: new Date(targetDateStr),
    dateString: targetDateStr,
    staffName: staffFilter && staffFilter !== 'all' ? staffFilter : 'Showroom Team',
    walkins: {
      visits: finalVisits,
      quotes,
      orders: converted,
    },
    conversionRate,
    quoteRate,
    followUpsCount,
    ordersCount: orders,
    salesValue,
    oldCustomers: oldCustomersCount > 0,
    oldCustomersCount,
    engineerCalls: engineerCallsCount > 0,
    engineerCallsCount,
    crossSell: crossSellItems.size > 0,
    crossSellItems: Array.from(crossSellItems),
    customers: matched,
  };
};

/**
 * Log or update a Daily KPI entry (Upsert by dateString + staffName)
 */
const { isValidDay, isAmount, isMonth } = require('../utils/input');

/** A salesperson without the KPI menu only ever sees and saves their own figures. */
const forcedStaff = (req) =>
  req.user?.role === 'employee' && !(Array.isArray(req.user.allowedMenus) && req.user.allowedMenus.includes('kpi')) ? req.user.name : null;

/** A plain message when a date or month in the address is not usable, otherwise null. */
const badDateInput = (query) => {
  for (const key of ['date', 'startDate', 'endDate']) {
    if (query[key] !== undefined && query[key] !== '' && !isValidDay(query[key])) return 'Enter dates like 2026-09-01.';
  }
  if (query.month !== undefined && query.month !== '' && !isMonth(query.month)) return 'Enter the month like 2026-09.';
  if (query.staffName !== undefined && typeof query.staffName !== 'string') return 'The staff name must be text.';
  return null;
};
const refuseBadDates = (req, res) => {
  const problem = badDateInput(req.query);
  if (problem) {
    res.status(400).json({ success: false, message: problem });
    return true;
  }
  return false;
};

exports.createOrUpdateKPI = async (req, res) => {
  try {
    const {
      date,
      staffName: askedStaffName,
      staffId,
      walkins = {},
      followUpsCount = 0,
      ordersCount = 0,
      salesValue = 0,
      oldCustomers = false,
      oldCustomersCount = 0,
      oldCustomerNotes = '',
      engineerCalls = false,
      engineerCallsCount = 0,
      engineerNotes = '',
      crossSell = false,
      crossSellItems = [],
      crossSellNotes = '',
      notes = '',
    } = req.body;
    const staffName = forcedStaff(req) || askedStaffName;

    if (typeof staffName !== 'string' || !staffName.trim()) {
      return res.status(400).json({ success: false, message: 'Staff name is required' });
    }
    if (staffName.trim().length > 80) {
      return res.status(400).json({ success: false, message: 'Staff name is too long' });
    }
    if (date !== undefined && date !== null && date !== '' && !isValidDay(date)) {
      return res.status(400).json({ success: false, message: 'Enter a valid date such as 2026-09-01' });
    }
    const w = walkins && typeof walkins === 'object' && !Array.isArray(walkins) ? walkins : {};
    for (const [label, value] of [
      ['Walk-in visits', w.visits], ['Quotations', w.quotes], ['Orders', w.orders], ['Follow-up calls', followUpsCount],
      ['Orders count', ordersCount], ['Sales value', salesValue], ['Repeat customers', oldCustomersCount], ['Engineer calls', engineerCallsCount],
    ]) {
      if (value !== undefined && value !== null && value !== '' && !isAmount(value, 1e9)) {
        return res.status(400).json({ success: false, message: `${label} must be a number from 0 upwards` });
      }
    }

    const targetDate = date ? new Date(date) : new Date();
    const dateString = toDateString(date ? (typeof date === 'string' ? date.trim() : targetDate) : targetDate);

    const updateDoc = {
      date: targetDate,
      dateString,
      staffName: staffName.trim(),
      staffId: staffId || undefined,
      walkins: {
        visits: Number(w.visits) || 0,
        quotes: Number(w.quotes) || 0,
        orders: Number(w.orders) || 0,
      },
      followUpsCount: Number(followUpsCount) || 0,
      ordersCount: Number(ordersCount) || 0,
      salesValue: Number(salesValue) || 0,
      oldCustomers: Boolean(oldCustomers),
      oldCustomersCount: Number(oldCustomersCount) || (oldCustomers ? 1 : 0),
      oldCustomerNotes: String(oldCustomerNotes || '').trim(),
      engineerCalls: Boolean(engineerCalls),
      engineerCallsCount: Number(engineerCallsCount) || (engineerCalls ? 1 : 0),
      engineerNotes: String(engineerNotes || '').trim(),
      crossSell: Boolean(crossSell),
      crossSellItems: Array.isArray(crossSellItems) ? crossSellItems : [],
      crossSellNotes: String(crossSellNotes || '').trim(),
      notes: String(notes || '').trim(),
      submittedBy: {
        userId: req.user?._id,
        name: req.user?.name || staffName,
        role: req.user?.role || 'employee',
      },
      updatedAt: new Date(),
    };

    const kpiRecord = await DailyKPI.findOneAndUpdate(
      { dateString, staffName: staffName.trim() },
      { $set: updateDoc },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    res.status(200).json({
      success: true,
      message: `Daily KPI for ${staffName} (${dateString}) saved successfully`,
      data: kpiRecord,
    });
  } catch (error) {
    console.error('Error in createOrUpdateKPI:', error);
    return sendServerError(res, error, 'saveDailyKPI', 'Failed to save Daily KPI.');
  }
};

/**
 * Get list of Daily KPI logs (combining manual logs + auto-CRM synthesis)
 */
exports.getKPIList = async (req, res) => {
  try {
    if (refuseBadDates(req, res)) return;
    const { date, startDate, endDate, month, limit = 100, page = 1 } = req.query;
    const staffName = forcedStaff(req) || req.query.staffName;
    const query = {};

    if (date) {
      query.dateString = date;
    } else if (startDate && endDate) {
      query.dateString = { $gte: startDate, $lte: endDate };
    } else if (month) {
      query.dateString = { $regex: `^${month}` };
    }

    if (staffName && staffName !== 'all') {
      query.staffName = staffName;
    }

    const records = await DailyKPI.find(query).sort({ dateString: -1, staffName: 1 }).lean();

    // Map existing records
    const formattedRecords = records.map((rec) => {
      const doc = { ...rec };
      const visits = doc.walkins?.visits || 0;
      const walkinOrders = doc.walkins?.orders || 0;
      const walkinQuotes = doc.walkins?.quotes || 0;

      doc.conversionRate = visits > 0 ? Number(((walkinOrders / visits) * 100).toFixed(1)) : 0;
      doc.quoteRate = visits > 0 ? Number(((walkinQuotes / visits) * 100).toFixed(1)) : 0;
      doc.source = 'logged';
      return doc;
    });

    // Check if today has a log; if not, automatically synthesize from CRM
    const todayStr = toDateString(new Date());
    const hasToday = formattedRecords.some((r) => r.dateString === todayStr);
    if (!hasToday && (!month || todayStr.startsWith(month))) {
      const autoToday = await calculateCrmKpiForDate(todayStr, staffName);
      if (autoToday.walkins.visits > 0 || autoToday.salesValue > 0 || autoToday.followUpsCount > 0) {
        autoToday.source = 'auto_crm';
        formattedRecords.unshift(autoToday);
      }
    }

    res.status(200).json({
      success: true,
      data: formattedRecords,
      total: formattedRecords.length,
      page: Number(page),
      limit: Number(limit),
    });
  } catch (error) {
    console.error('Error in getKPIList:', error);
    return sendServerError(res, error, 'getKPIList', 'Failed to retrieve KPI list.');
  }
};

/**
 * Get Specific Day Performance Breakdown (Deep Dive per Day)
 */
const mergedDay = async (targetDateStr, staffName) => {

  const scope = shiftScope(await DailyKPI.find({ dateString: targetDateStr }).lean(), staffName);
  const savedKpis = scope.sheets;
  const liveCrmCalc = await calculateCrmKpiForDate(targetDateStr, staffName, scope);

  // 3. Compute day KPI: Merge saved KPI with CRM customer details
  let finalKpi;
  if (savedKpis.length > 0) {
    // Sum up if multiple staff logs exist
    const totalVisits = savedKpis.reduce((acc, k) => acc + (k.walkins?.visits || 0), 0) + liveCrmCalc.walkins.visits;
    const totalQuotes = savedKpis.reduce((acc, k) => acc + (k.walkins?.quotes || 0), 0) + liveCrmCalc.walkins.quotes;
    const totalOrders = savedKpis.reduce((acc, k) => acc + (k.walkins?.orders || 0), 0) + liveCrmCalc.walkins.orders;
    const totalSales = savedKpis.reduce((acc, k) => acc + (Number(k.salesValue) || 0), 0) + liveCrmCalc.salesValue;
    const totalFollowups = savedKpis.reduce((acc, k) => acc + (Number(k.followUpsCount) || 0), 0) + liveCrmCalc.followUpsCount;
    const totalBills = savedKpis.reduce((acc, k) => acc + (Number(k.ordersCount) || 0), 0) + liveCrmCalc.ordersCount;

    const crossSellSet = new Set();
    savedKpis.forEach((k) => (k.crossSellItems || []).forEach((item) => crossSellSet.add(item)));
    liveCrmCalc.crossSellItems.forEach((item) => crossSellSet.add(item));

    finalKpi = {
      dateString: targetDateStr,
      staffName: staffName && staffName !== 'all' ? staffName : 'Showroom Team',
      walkins: {
        visits: totalVisits,
        quotes: totalQuotes,
        orders: totalOrders,
      },
      conversionRate: totalVisits > 0 ? Number(((totalOrders / totalVisits) * 100).toFixed(1)) : liveCrmCalc.conversionRate,
      quoteRate: totalVisits > 0 ? Number(((totalQuotes / totalVisits) * 100).toFixed(1)) : liveCrmCalc.quoteRate,
      followUpsCount: totalFollowups,
      ordersCount: totalBills,
      salesValue: totalSales,
      oldCustomers: savedKpis.some((k) => k.oldCustomers) || liveCrmCalc.oldCustomers,
      oldCustomersCount: savedKpis.reduce((acc, k) => acc + (k.oldCustomersCount || 0), 0) + liveCrmCalc.oldCustomersCount,
      engineerCalls: savedKpis.some((k) => k.engineerCalls) || liveCrmCalc.engineerCalls,
      engineerCallsCount: savedKpis.reduce((acc, k) => acc + (k.engineerCallsCount || 0), 0) + liveCrmCalc.engineerCallsCount,
      crossSell: savedKpis.some((k) => k.crossSell) || liveCrmCalc.crossSell,
      crossSellItems: Array.from(crossSellSet),
      notes: savedKpis.map((k) => k.notes).filter(Boolean).join(' • '),
      isSaved: true,
      source: scope.teamDay(targetDateStr) ? 'team' :
        liveCrmCalc.customers.some(c => !scope.covers(targetDateStr, c.salesperson)) ? 'mixed' : 'staff',
    };
  } else {
    finalKpi = {
      ...liveCrmCalc,
      isSaved: false,
      source: 'auto_crm',
    };
  }

  const shifts = savedKpis.map(({ staffName, ordersCount, salesValue, walkins }) =>
    ({ staffName, ordersCount, salesValue, walkins }));
  return { ...finalKpi, shifts, customers: liveCrmCalc.customers };
};

exports.getDayPerformance = async (req, res) => {
  try {
    if (refuseBadDates(req, res)) return;
    const staffName = forcedStaff(req) || req.query.staffName;
    const targetDateStr = toDateString(req.query.date || new Date());
    const { customers, ...finalKpi } = await mergedDay(targetDateStr, staffName);
    // Compare like-for-like, including submitted shifts on the previous day.
    const prevDateObj = new Date(new Date(targetDateStr).getTime() - 86400000);
    const prevDateStr = prevDateObj.toISOString().slice(0, 10);
    const prevCrmCalc = await mergedDay(prevDateStr, staffName);

    const salesDiff = finalKpi.salesValue - prevCrmCalc.salesValue;
    const ordersDiff = finalKpi.ordersCount - prevCrmCalc.ordersCount;
    const visitsDiff = finalKpi.walkins.visits - prevCrmCalc.walkins.visits;

    res.status(200).json({
      success: true,
      data: {
        date: targetDateStr,
        kpi: finalKpi,
        customers,
        comparison: {
          previousDate: prevDateStr,
          salesDiff,
          ordersDiff,
          visitsDiff,
          salesGrowthPercent: prevCrmCalc.salesValue > 0
            ? Number(((salesDiff / prevCrmCalc.salesValue) * 100).toFixed(1))
            : (finalKpi.salesValue > 0 ? 100 : 0),
        },
      },
    });
  } catch (error) {
    console.error('Error in getDayPerformance:', error);
    return sendServerError(res, error, 'getDayPerformance', 'Failed to retrieve day performance.');
  }
};

/**
 * Get Day-by-Day Monthly Performance Trends (for Day-wise Bar / Matrix charts)
 */
exports.getDailyTrends = async (req, res) => {
  try {
    if (refuseBadDates(req, res)) return;
    const { month } = req.query;
    const staffName = forcedStaff(req) || req.query.staffName;
    const targetMonth = month || toDateString(new Date()).substring(0, 7); // 'YYYY-MM'

    const [year, mon] = targetMonth.split('-').map(Number);
    const daysInMonth = new Date(year, mon, 0).getDate();

    // Fetch all customers & saved KPIs for this month (lean + field projection)
    const [allCustomers, rawSheets] = await Promise.all([
      Customer.find({ status: { $ne: 'archived' } }).select('customerId data status createdAt updatedAt').lean(),
      DailyKPI.find({ dateString: { $regex: `^${targetMonth}` } }).lean(),
    ]);

    const { sheets: savedKpis } = shiftScope(rawSheets, staffName);
    const staffToShow = staffName && staffName !== 'all' ? staffName : null;
    const extractedCustomers = allCustomers
      .map(extractCustomerData)
      .filter((c) => !staffToShow || isSameStaff(c.salesperson, staffToShow));

    const dailyTrends = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const dayStr = `${targetMonth}-${String(day).padStart(2, '0')}`;

      // Check saved KPI
      const daySavedKpis = savedKpis.filter((k) => k.dateString === dayStr);

      // Check pre-extracted CRM customers
      const dayCustomers = extractedCustomers.filter(
        (c) => c.entryDate === dayStr
      );

      let salesValue = 0;
      let converted = 0;
      let ordersCount = 0;
      let visits = 0;
      let quotes = 0;
      let followUps = 0;

      // saved sheets first; then the CRM fills in for people who have no sheet that day (the leads in
      // `extractedCustomers` are already extracted: running them through the extractor again would blank them out)
      const wholeDayCovered = daySavedKpis.some((k) => /^(showroom team|all)$/i.test(String(k.staffName || '').trim()));
      const coveredStaff = new Set(daySavedKpis.map((k) => normalizeStaff(k.staffName)));
      daySavedKpis.forEach((k) => {
        salesValue += (Number(k.salesValue) || 0);
        converted += Number(k.walkins?.orders) || 0;
        ordersCount += (Number(k.ordersCount) || 0);
        visits += (Number(k.walkins?.visits) || 0);
        quotes += (Number(k.walkins?.quotes) || 0);
        followUps += (Number(k.followUpsCount) || 0);
      });
      if (!wholeDayCovered) {
        const open = (c) => !coveredStaff.has(normalizeStaff(c.salesperson));
        dayCustomers.filter(open).forEach((cust) => {
          visits += 1;
          if (cust.status === 'Order Confirmed') converted += 1;
          if (cust.status === 'Quotation' || cust.status === 'Negotiation' || cust.quotedValue > 0) quotes += 1;
          followUps += 1;
        });
        // orders count on the day they were confirmed
        extractedCustomers
          .filter((c) => c.status === 'Order Confirmed' && (c.orderDate || c.entryDate) === dayStr && open(c))
          .forEach((cust) => {
            ordersCount += 1;
            salesValue += (cust.orderValue || 0);
          });
      }

      const conversionRate = visits > 0 ? Number(((converted / visits) * 100).toFixed(1)) : 0;

      dailyTrends.push({
        date: dayStr,
        dayNumber: day,
        dayOfWeek: new Date(dayStr).toLocaleDateString('en-US', { weekday: 'short' }),
        salesValue,
        ordersCount,
        visits,
        quotes,
        followUps,
        conversionRate,
        customerCount: dayCustomers.length,
        hasActivity: salesValue > 0 || ordersCount > 0 || visits > 0 || dayCustomers.length > 0,
      });
    }

    res.status(200).json({
      success: true,
      data: {
        month: targetMonth,
        totalDays: daysInMonth,
        trends: dailyTrends,
      },
    });
  } catch (error) {
    console.error('Error in getDailyTrends:', error);
    return sendServerError(res, error, 'getDailyTrends', 'Failed to generate daily trends.');
  }
};

/**
 * Get High-Level KPI Summary & Aggregations
 */
exports.getKPISummary = async (req, res) => {
  try {
    if (refuseBadDates(req, res)) return;
    const { startDate, endDate, month } = req.query;
    const staffName = forcedStaff(req) || req.query.staffName;
    const currentMonth = month || toDateString(new Date()).substring(0, 7);

    // Fetch both saved KPIs and all CRM records (lean + field projection)
    const [allCustomers, rawSheets] = await Promise.all([
      Customer.find({ status: { $ne: 'archived' } }).select('customerId data status createdAt updatedAt').lean(),
      DailyKPI.find({ dateString: { $regex: `^${currentMonth}` } }).lean(),
    ]);

    const { sheets: savedKpis, covers: isCovered } = shiftScope(rawSheets, staffName);
    let totalSalesValue = 0;
    let totalOrdersCount = 0;
    let totalVisits = 0;
    let totalQuotes = 0;
    let totalWalkinOrders = 0;
    let totalFollowUps = 0;
    let oldCustomersDays = 0;
    let engineerCallsDays = 0;
    let crossSellDays = 0;

    const staffMap = {};

    // 1. Process saved KPIs
    savedKpis.forEach((r) => {


      const sVal = Number(r.salesValue) || 0;
      const oCount = Number(r.ordersCount) || 0;
      const fCount = Number(r.followUpsCount) || 0;
      const v = Number(r.walkins?.visits) || 0;
      const q = Number(r.walkins?.quotes) || 0;
      const wo = Number(r.walkins?.orders) || 0;

      totalSalesValue += sVal;
      totalOrdersCount += oCount;
      totalFollowUps += fCount;
      totalVisits += v;
      totalQuotes += q;
      totalWalkinOrders += wo;

      if (r.oldCustomers) oldCustomersDays += 1;
      if (r.engineerCalls) engineerCallsDays += 1;
      if (r.crossSell) crossSellDays += 1;

      if (!staffMap[r.staffName]) {
        staffMap[r.staffName] = {
          staffName: r.staffName,
          salesValue: 0,
          ordersCount: 0,
          visits: 0,
          quotes: 0,
          walkinOrders: 0,
          followUps: 0,
          logsCount: 0,
        };
      }

      staffMap[r.staffName].salesValue += sVal;
      staffMap[r.staffName].ordersCount += oCount;
      staffMap[r.staffName].visits += v;
      staffMap[r.staffName].quotes += q;
      staffMap[r.staffName].walkinOrders += wo;
      staffMap[r.staffName].followUps += fCount;
      staffMap[r.staffName].logsCount += 1;
    });

    // 2. Process CRM customers for the days and people that have no saved sheet. A saved sheet covers one person for
    //    one day (a "Showroom Team" sheet covers everyone that day), so one person's sheet never hides a colleague's leads.
    const personRow = (name) => {
      if (!staffMap[name]) {
        staffMap[name] = { staffName: name, salesValue: 0, ordersCount: 0, visits: 0, quotes: 0, walkinOrders: 0, followUps: 0, logsCount: 0 };
      }
      return staffMap[name];
    };

    allCustomers.forEach((doc) => {
      const c = extractCustomerData(doc);
      if (staffName && staffName !== 'all' && !isSameStaff(c.salesperson, staffName)) return;
      const sName = c.salesperson || 'Showroom Staff';

      // walk-ins, quotations and the first contact belong to the day the lead was entered
      if (c.entryDate.substring(0, 7) === currentMonth && !isCovered(c.entryDate, c.salesperson)) {
        totalVisits += 1;
        if (c.status === 'Quotation' || c.status === 'Negotiation' || c.quotedValue > 0) totalQuotes += 1;
        totalFollowUps += 1;
        const row = personRow(sName);
        row.visits += 1;
        if (c.status === 'Order Confirmed') {
          totalWalkinOrders += 1;
          row.walkinOrders += 1;
        }
        row.followUps += 1;
        if (c.status === 'Quotation' || c.status === 'Negotiation' || c.quotedValue > 0) row.quotes += 1;
      }

      // orders belong to the day they were confirmed
      const orderDay = c.orderDate || c.entryDate;
      if (c.status === 'Order Confirmed' && orderDay.substring(0, 7) === currentMonth && !isCovered(orderDay, c.salesperson)) {
        const value = c.orderValue || 0;
        totalOrdersCount += 1;
        totalSalesValue += value;
        const row = personRow(sName);
        row.salesValue += value;
        row.ordersCount += 1;
      }
    });

    const staffLeaderboard = Object.values(staffMap).map((s) => ({
      ...s,
      conversionRate: s.visits > 0 ? Number(((s.walkinOrders / s.visits) * 100).toFixed(1)) : 0,
    })).sort((a, b) => b.salesValue - a.salesValue);

    const overallConversion = totalVisits > 0
      ? Number(((totalWalkinOrders / totalVisits) * 100).toFixed(1))
      : 0;

    const overallQuoteRate = totalVisits > 0
      ? Number(((totalQuotes / totalVisits) * 100).toFixed(1))
      : 0;

    // Today's snapshot
    const todayString = toDateString(new Date());
    const todayCalc = await mergedDay(todayString, staffName);

    res.status(200).json({
      success: true,
      data: {
        summary: {
          totalSalesValue,
          totalOrdersCount,
          totalVisits,
          totalQuotes,
          totalWalkinOrders,
          overallConversion,
          overallQuoteRate,
          totalFollowUps,
          oldCustomersDays,
          engineerCallsDays,
          crossSellDays,
          totalLogsCount: savedKpis.length,
        },
        today: {
          todayString,
          todaySales: todayCalc.salesValue,
          todayOrders: todayCalc.ordersCount,
          todayVisits: todayCalc.walkins.visits,
          todayQuotes: todayCalc.walkins.quotes,
          todayFollowUps: todayCalc.followUpsCount,
        },
        staffLeaderboard,
      },
    });
  } catch (error) {
    console.error('Error in getKPISummary:', error);
    return sendServerError(res, error, 'getKPISummary', 'Failed to generate KPI summary.');
  }
};

/**
 * Auto-Calculate KPI values from CRM Customer records for a specified date & staff
 */
exports.getAutoFillFromCRM = async (req, res) => {
  try {
    if (refuseBadDates(req, res)) return;
    const { date } = req.query;
    const staffName = forcedStaff(req) || req.query.staffName;
    const targetDateStr = date ? toDateString(date) : toDateString(new Date());

    const result = await calculateCrmKpiForDate(targetDateStr, staffName);
    const saved = staffName && staffName !== 'all'
      ? await DailyKPI.findOne({ dateString: targetDateStr, staffName }).lean() : null;

    res.status(200).json({
      success: true,
      data: {
        date: targetDateStr,
        staffName: staffName || '',
        matchedCustomersCount: result.customers.length,
        savedKpi: saved,
        autoValues: {
          walkins: result.walkins,
          followUpsCount: result.followUpsCount,
          ordersCount: result.ordersCount,
          salesValue: result.salesValue,
          oldCustomers: result.oldCustomers,
          oldCustomersCount: result.oldCustomersCount,
          engineerCalls: result.engineerCalls,
          engineerCallsCount: result.engineerCallsCount,
          crossSell: result.crossSell,
          crossSellItems: result.crossSellItems,
        },
        customers: result.customers,
      },
    });
  } catch (error) {
    console.error('Error in getAutoFillFromCRM:', error);
    return sendServerError(res, error, 'getAutoFillFromCRM', 'Failed to auto-calculate CRM metrics.');
  }
};

/**
 * Delete a KPI record by ID
 */
exports.deleteKPI = async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await DailyKPI.findByIdAndDelete(id);

    if (!deleted) {
      return res.status(404).json({ success: false, message: 'KPI record not found' });
    }

    res.status(200).json({
      success: true,
      message: 'Daily KPI record removed',
    });
  } catch (error) {
    console.error('Error in deleteKPI:', error);
    return sendServerError(res, error, 'deleteKPI', 'Failed to delete KPI record.');
  }
};
