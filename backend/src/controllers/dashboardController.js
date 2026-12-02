const Customer = require('../models/Customer');
const DailyKPI = require('../models/DailyKPI');
const LostSale = require('../models/LostSale');
const SalesTarget = require('../models/SalesTarget');
const User = require('../models/User');
const { normalizeStaff } = require('../utils/staff');

// Helper to format Date to 'YYYY-MM-DD' in the server's LOCAL timezone.
// (toISOString() is UTC and returns "yesterday" for the first hours of an IST day.)
const pad2 = (n) => String(n).padStart(2, '0');
const localDateString = (dateObj) => `${dateObj.getFullYear()}-${pad2(dateObj.getMonth() + 1)}-${pad2(dateObj.getDate())}`;
const toDateString = (d) => {
  if (!d) return localDateString(new Date());
  // Plain 'YYYY-MM-DD' strings are already calendar dates: keep as-is
  if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  const dateObj = typeof d === 'string' ? new Date(d) : d;
  if (isNaN(dateObj.getTime())) return localDateString(new Date());
  return localDateString(dateObj);
};

const isValidMonth = (m) => typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
const prevMonthOf = (m) => {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo - 2, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
};
const daysInMonthOf = (m) => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(y, mo, 0).getDate();
};

// older records may say "Lost Sale" or "Sale Lost": all of them are lost
const OPEN_STATUS = (st) => st !== 'Order Confirmed' && !/lost/i.test(String(st || ''));
// a tile budget is not a quotation: only a quoted stage or a quoted value counts
const IS_QUOTE = (c) => c.status === 'Quotation' || c.status === 'Negotiation' || c.quotedValue > 0;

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
    quotedValue: Number(d.quotationValue) || 0,
    orderValue: Number(d.orderValue) || (d.status === 'Order Confirmed' ? (Number(d.quotationValue) || Number(d.tileBudget) || 0) : 0),
    requirement: d.requirement || '',
    approxQuantity: d.approxQuantity || '',
    nextFollowUp: d.nextFollowUp || '',
    lastFollowUp: d.lastFollowUp || '',
    lastReason: d.lastReason || '',
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
};

/**
 * Get Comprehensive Executive Dashboard Metrics
 */
exports.getDashboardMetrics = async (req, res) => {
  try {
    const { month } = req.query;
    if (month && !isValidMonth(month)) {
      return res.status(400).json({ success: false, message: 'Invalid month. Use YYYY-MM (for example 2026-11).' });
    }
    const targetMonth = month || toDateString(new Date()).substring(0, 7); // 'YYYY-MM'
    const prevMonth = prevMonthOf(targetMonth);
    const todayStr = toDateString(new Date());

    // 0. Fetch live active showroom users strictly from User collection (Single Source of Truth)
    const liveUsers = await User.find({ active: { $ne: false } }).select('name role').sort({ name: 1 }).lean();
    // The performance matrix is for sales executives: leave owner/admin accounts out (unless no employees exist yet)
    // (Roles in existing databases include legacy values such as 'superadmin', so exclude by name instead of allow-listing.)
    const NON_SALES_ROLES = ['owner', 'admin', 'superadmin'];
    const salesUsers = liveUsers.filter((u) => !NON_SALES_ROLES.includes(String(u.role || '').toLowerCase()));
    const liveStaffNames = [...new Set((salesUsers.length > 0 ? salesUsers : liveUsers).map((u) => u.name))];

    // 1. Fetch Sales Target config for the month
    let targetDoc = await SalesTarget.findOne({ month: targetMonth });
    if (!targetDoc) {
      const defaultPerStaff = liveStaffNames.length > 0 ? Math.round(2500000 / liveStaffNames.length) : 625000;
      targetDoc = {
        month: targetMonth,
        showroomTarget: 2500000,
        enableStaffTargets: true,
        staffTargets: liveStaffNames.map((name) => ({ staffName: name, target: defaultPerStaff, disabled: false })),
      };
    }

    const enableStaffTargets = targetDoc.enableStaffTargets !== false;

    // 2. Fetch all active customers, KPIs, and Lost Sales
    const [allCustomers, allKpis, allLostSales, prevKpis] = await Promise.all([
      Customer.find({ status: { $ne: 'archived' } }).lean(),
      DailyKPI.find({ dateString: { $regex: `^${targetMonth}` } }).lean(),
      LostSale.find({ dateString: { $regex: `^${targetMonth}` }, status: { $ne: 'win_back' } }).lean(),
      DailyKPI.find({ dateString: { $regex: `^${prevMonth}` } }).lean(),
    ]);

    // Accumulators for the smarter-dashboard widgets
    const daysInMonth = daysInMonthOf(targetMonth);
    const dayBuckets = {}; // 'YYYY-MM-DD' -> { sales, orders, walkins }
    for (let i = 1; i <= daysInMonth; i += 1) {
      dayBuckets[`${targetMonth}-${pad2(i)}`] = { sales: 0, orders: 0, walkins: 0, kSales: 0, kOrders: 0, kWalkins: 0 };
    }
    const statusMap = {}; // open pipeline by status
    const sourceMap = {}; // lead source performance for target month
    const openDeals = [];
    const prev = { sales: 0, orders: 0, walkins: 0, quotes: 0 };

    // 3. Process Customer records for the target month
    let monthActualSales = 0;
    let monthOrdersCount = 0;
    let monthQuotesCount = 0;
    let monthWalkinsCount = 0;
    let totalPipelineValue = 0;
    let hotPipelineValue = 0;
    let pendingFollowupsCount = 0;
    let overdueFollowupsCount = 0;

    const overdueFollowupList = [];
    const recentDealWins = [];

    // Map for staff tracking - ONLY for users that exist in Showroom Staff User collection
    const staffMap = {};
    liveStaffNames.forEach((name) => {
      const savedTargetObj = (targetDoc?.staffTargets || []).find((st) => st.staffName === name);
      const isTargetDisabled = !enableStaffTargets || (savedTargetObj && savedTargetObj.disabled === true);
      const targetVal = isTargetDisabled ? 0 : (savedTargetObj?.target || 0);

      // CRM figures and KPI-sheet figures are kept apart: a sale that is in both is one sale, so the larger counts
      // (the same rule as the showroom totals below)
      staffMap[name] = {
        staff: name,
        target: targetVal,
        targetDisabled: isTargetDisabled,
        crmSales: 0, crmQuotes: 0, crmOrders: 0,
        kpiSales: 0, kpiQuotes: 0, kpiOrders: 0,
      };
    });
    // find a person by their whole name, ignoring capitals, extra spaces and a "(role)" suffix
    const staffKeyByName = {};
    liveStaffNames.forEach((name) => {
      staffKeyByName[normalizeStaff(name)] = name;
    });
    const staffFor = (name) => staffMap[staffKeyByName[normalizeStaff(name)]];

    // Merge saved KPI records if available
    allKpis.forEach((k) => {
      const sVal = Number(k.salesValue) || 0;
      const oCount = Number(k.ordersCount) || 0;
      const v = Number(k.walkins?.visits) || 0;
      const q = Number(k.walkins?.quotes) || 0;

      const person = k.staffName ? staffFor(k.staffName) : null;
      if (person) {
        person.kpiSales += sVal;
        person.kpiOrders += oCount;
        person.kpiQuotes += q;
      }
    });

    allCustomers.forEach((doc) => {
      const c = extractCustomerData(doc);
      const cMonth = c.entryDate.substring(0, 7);

      // Check if lead belongs to this month
      const isThisMonth = cMonth === targetMonth;

      if (isThisMonth) {
        const bucket = dayBuckets[c.entryDate];
        if (bucket) {
          bucket.walkins += 1;
          if (c.status === 'Order Confirmed') {
            bucket.orders += 1;
            bucket.sales += c.orderValue || c.quotationValue || 0;
          }
        }
        const src = c.leadSource || 'Unknown';
        if (!sourceMap[src]) sourceMap[src] = { source: src, leads: 0, orders: 0, revenue: 0 };
        sourceMap[src].leads += 1;
        if (c.status === 'Order Confirmed') {
          sourceMap[src].orders += 1;
          sourceMap[src].revenue += c.orderValue || c.quotationValue || 0;
        }
        monthWalkinsCount += 1;
        if (IS_QUOTE(c)) {
          monthQuotesCount += 1;
        }
        if (c.status === 'Order Confirmed') {
          monthOrdersCount += 1;
          const val = c.orderValue || c.quotationValue || 0;
          monthActualSales += val;

          recentDealWins.push({
            customerId: c.customerId,
            customerName: c.customerName,
            phone: c.phone,
            orderValue: val,
            salesperson: c.salesperson,
            date: c.entryDate,
          });
        }

        // Staff attribution - attribute sales if salesperson matches an existing showroom staff user
        const person = staffFor(c.salesperson);
        if (person) {
          if (c.status === 'Order Confirmed') {
            person.crmSales += (c.orderValue || c.quotationValue || 0);
            person.crmOrders += 1;
          }
          if (IS_QUOTE(c)) {
            person.crmQuotes += 1;
          }
        }
      }

      // Previous-month comparison (customer records)
      if (cMonth === prevMonth) {
        prev.walkins += 1;
        if (IS_QUOTE(c)) prev.quotes += 1;
        if (c.status === 'Order Confirmed') {
          prev.orders += 1;
          prev.sales += c.orderValue || c.quotationValue || 0;
        }
      }

      // Pipeline Intelligence (All open active deals in CRM regardless of entry month)
      if (OPEN_STATUS(c.status)) {
        const dealVal = c.quotationValue || 0;
        totalPipelineValue += dealVal;

        if (!statusMap[c.status]) statusMap[c.status] = { status: c.status, count: 0, value: 0 };
        statusMap[c.status].count += 1;
        statusMap[c.status].value += dealVal;

        openDeals.push({
          customerId: c.customerId,
          customerName: c.customerName,
          phone: c.phone,
          salesperson: c.salesperson,
          status: c.status,
          quotationValue: dealVal,
          nextFollowUp: c.nextFollowUp,
          requirement: c.requirement,
        });

        // Hot Pipeline: Deals in Negotiation stage or budget >= 1 Lakh
        if (c.status === 'Negotiation' || dealVal >= 100000) {
          hotPipelineValue += dealVal;
        }

        // Follow-up Tracking
        if (c.nextFollowUp) {
          if (c.nextFollowUp < todayStr) {
            overdueFollowupsCount += 1;
            const diffTime = Math.abs(new Date(todayStr) - new Date(c.nextFollowUp));
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

            overdueFollowupList.push({
              customerId: c.customerId,
              customerName: c.customerName,
              phone: c.phone,
              salesperson: c.salesperson,
              nextFollowUp: c.nextFollowUp,
              daysOverdue: diffDays,
              quotationValue: dealVal,
              status: c.status,
              requirement: c.requirement,
            });
          } else {
            pendingFollowupsCount += 1;
          }
        } else if (c.status === 'Follow-up' || c.status === 'Newly Contacted' || c.status === 'New Lead') {
          pendingFollowupsCount += 1;
        }
      }
    });

    // If actualSales from DailyKPI is higher, use the higher verified total
    const kpiTotalSales = allKpis.reduce((acc, k) => acc + (Number(k.salesValue) || 0), 0);
    const kpiTotalOrders = allKpis.reduce((acc, k) => acc + (Number(k.ordersCount) || 0), 0);
    const kpiTotalVisits = allKpis.reduce((acc, k) => acc + (Number(k.walkins?.visits) || 0), 0);
    const kpiTotalQuotes = allKpis.reduce((acc, k) => acc + (Number(k.walkins?.quotes) || 0), 0);

    const finalActualSales = Math.max(monthActualSales, kpiTotalSales);
    const finalOrdersCount = Math.max(monthOrdersCount, kpiTotalOrders);
    const finalWalkinsCount = Math.max(monthWalkinsCount, kpiTotalVisits);
    const finalQuotesCount = Math.max(monthQuotesCount, kpiTotalQuotes);

    // Daily trend: take the higher of CRM-derived vs staff-entered KPI figures per day
    allKpis.forEach((k) => {
      const b = dayBuckets[k.dateString];
      if (!b) return;
      b.kSales += Number(k.salesValue) || 0;
      b.kOrders += Number(k.ordersCount) || 0;
      b.kWalkins += Number(k.walkins?.visits) || 0;
    });
    const dailyTrend = Object.keys(dayBuckets).sort().map((date) => {
      const b = dayBuckets[date];
      return {
        date,
        sales: Math.max(b.sales, b.kSales),
        orders: Math.max(b.orders, b.kOrders),
        walkins: Math.max(b.walkins, b.kWalkins),
      };
    });

    // Previous month: prefer the larger of CRM-derived and KPI-entered totals (same rule as the current month)
    const prevKpiSales = prevKpis.reduce((a, k) => a + (Number(k.salesValue) || 0), 0);
    const prevKpiOrders = prevKpis.reduce((a, k) => a + (Number(k.ordersCount) || 0), 0);
    const prevKpiVisits = prevKpis.reduce((a, k) => a + (Number(k.walkins?.visits) || 0), 0);
    const prevKpiQuotes = prevKpis.reduce((a, k) => a + (Number(k.walkins?.quotes) || 0), 0);
    const previous = {
      month: prevMonth,
      actualSales: Math.max(prev.sales, prevKpiSales),
      orders: Math.max(prev.orders, prevKpiOrders),
      walkins: Math.max(prev.walkins, prevKpiVisits),
      quotations: Math.max(prev.quotes, prevKpiQuotes),
    };
    previous.conversionRate = previous.walkins > 0 ? Number(((previous.orders / previous.walkins) * 100).toFixed(1)) : 0;

    // Compute Rates
    const salesTarget = targetDoc.showroomTarget || 2500000;
    const achievementPercent = salesTarget > 0 ? Number(((finalActualSales / salesTarget) * 100).toFixed(1)) : 0;

    const conversionRate = finalWalkinsCount > 0
      ? Number(((finalOrdersCount / finalWalkinsCount) * 100).toFixed(1))
      : (finalQuotesCount > 0 ? Number(((finalOrdersCount / finalQuotesCount) * 100).toFixed(1)) : 0);

    const quoteRate = finalWalkinsCount > 0 ? Number(((finalQuotesCount / finalWalkinsCount) * 100).toFixed(1)) : 0;
    const averageBillValue = finalOrdersCount > 0 ? Math.round(finalActualSales / finalOrdersCount) : 0;

    // 4. Compile Salesperson Performance Matrix
    const salespersonPerformance = Object.values(staffMap).map((s) => {
      const sales = Math.max(s.crmSales, s.kpiSales);
      const quotes = Math.max(s.crmQuotes, s.kpiQuotes);
      const orders = Math.max(s.crmOrders, s.kpiOrders);
      const isOff = s.targetDisabled || s.target <= 0;
      const staffTarget = isOff ? 0 : s.target;
      const achieved = staffTarget > 0 ? Number(((sales / staffTarget) * 100).toFixed(1)) : 0;
      const conversion = quotes > 0
        ? Number(((orders / quotes) * 100).toFixed(1))
        : (orders > 0 ? 100 : 0);

      return {
        staff: s.staff,
        target: staffTarget,
        targetDisabled: isOff,
        sales,
        achieved,
        quotes,
        orders,
        conversion,
      };
    }).sort((a, b) => b.sales - a.sales);

    // Forecast (only meaningful for the month in progress)
    const isCurrentMonth = targetMonth === todayStr.substring(0, 7);
    const isPastMonth = targetMonth < todayStr.substring(0, 7);
    const daysElapsed = isCurrentMonth ? Math.max(1, Number(todayStr.substring(8, 10))) : (isPastMonth ? daysInMonth : 0);
    const projectedSales = daysElapsed > 0 ? Math.round((finalActualSales / daysElapsed) * daysInMonth) : 0;
    const daysLeft = isCurrentMonth ? Math.max(0, daysInMonth - daysElapsed) : 0;
    const remainingToTarget = Math.max(0, salesTarget - finalActualSales);
    const forecast = {
      isCurrentMonth,
      daysInMonth,
      daysElapsed,
      daysLeft,
      projectedSales,
      projectedAchievement: salesTarget > 0 ? Number(((projectedSales / salesTarget) * 100).toFixed(1)) : 0,
      remainingToTarget,
      requiredDailyRate: daysLeft > 0 ? Math.round(remainingToTarget / daysLeft) : 0,
      currentDailyRate: daysElapsed > 0 ? Math.round(finalActualSales / daysElapsed) : 0,
    };

    const statusBreakdown = Object.values(statusMap).sort((a, b) => b.count - a.count);
    const leadSources = Object.values(sourceMap).sort((a, b) => b.leads - a.leads).slice(0, 8);
    const topOpportunities = openDeals.sort((a, b) => b.quotationValue - a.quotationValue).slice(0, 5);

    const reasonMap = {};
    allLostSales.forEach((l) => {
      const r = (l.lostReason || 'Not specified').trim() || 'Not specified';
      if (!reasonMap[r]) reasonMap[r] = { reason: r, count: 0, value: 0 };
      reasonMap[r].count += 1;
      reasonMap[r].value += Number(l.quoteValue) || 0;
    });
    const lostReasons = Object.values(reasonMap).sort((a, b) => b.count - a.count).slice(0, 5);

    // Sort overdue follow-ups by urgency (most overdue first)
    overdueFollowupList.sort((a, b) => b.daysOverdue - a.daysOverdue);

    // Sort recent deal wins (newest first)
    recentDealWins.sort((a, b) => (b.date > a.date ? 1 : -1));

    res.status(200).json({
      success: true,
      data: {
        month: targetMonth,
        todayStr,
        enableStaffTargets,
        kpi: {
          salesTarget,
          actualSales: finalActualSales,
          achievementPercent,
          totalWalkins: finalWalkinsCount,
          quotations: finalQuotesCount,
          orders: finalOrdersCount,
          conversionRate,
          quoteRate,
          pendingFollowups: pendingFollowupsCount,
          overdueFollowups: overdueFollowupsCount,
          totalPipelineValue,
          hotPipelineValue,
          averageBillValue,
        },
        previous,
        forecast,
        dailyTrend,
        statusBreakdown,
        leadSources,
        topOpportunities,
        lostReasons,
        // Full totals so the UI can offer "View all" when a panel is capped at 5
        counts: {
          overdue: overdueFollowupList.length,
          wins: recentDealWins.length,
          openDeals: openDeals.length,
        },
        generatedAt: new Date().toISOString(),
        salespersonPerformance,
        overdueFollowupsList: overdueFollowupList.slice(0, 5),
        recentDealWins: recentDealWins.slice(0, 5),
        lostSalesSummary: {
          totalLostDeals: allLostSales.length,
          totalLostValue: allLostSales.reduce((acc, s) => acc + (Number(s.quoteValue) || 0), 0),
        },
      },
    });
  } catch (error) {
    console.error('Error in getDashboardMetrics:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to compute dashboard metrics' });
  }
};

/**
 * Update Monthly Sales Target and Staff Allocations
 */
exports.updateSalesTargets = async (req, res) => {
  try {
    const { month, showroomTarget, enableStaffTargets = true, staffTargets = [] } = req.body;
    const targetMonth = month === undefined || month === null || month === '' ? toDateString(new Date()).substring(0, 7) : month;
    if (!require('../utils/input').isMonth(targetMonth)) {
      return res.status(400).json({ success: false, message: 'Month must look like 2026-09' });
    }
    if (!Array.isArray(staffTargets)) {
      return res.status(400).json({ success: false, message: 'Staff targets must be a list' });
    }
    const cleanTargets = [];
    for (const st of staffTargets) {
      if (!st || typeof st.staffName !== 'string' || !st.staffName.trim()) {
        return res.status(400).json({ success: false, message: 'Every staff target needs a name' });
      }
      const amount = st.target === undefined || st.target === null || st.target === '' ? 0 : Number(st.target);
      if (!Number.isFinite(amount) || amount < 0 || amount > 1e10) {
        return res.status(400).json({ success: false, message: `The target for ${st.staffName.trim()} must be zero or more` });
      }
      cleanTargets.push({ staffName: st.staffName.trim(), target: amount, disabled: Boolean(st.disabled) });
    }

    const numericTarget = Number(showroomTarget);
    if (showroomTarget === undefined || showroomTarget === null || showroomTarget === '' || !Number.isFinite(numericTarget) || numericTarget < 0 || numericTarget > 1e11) {
      return res.status(400).json({ success: false, message: 'Valid showroom target is required' });
    }

    const updated = await SalesTarget.findOneAndUpdate(
      { month: targetMonth },
      {
        $set: {
          month: targetMonth,
          showroomTarget: Number(showroomTarget),
          enableStaffTargets: Boolean(enableStaffTargets),
          staffTargets: cleanTargets,
          updatedBy: {
            userId: req.user?._id,
            name: req.user?.name || 'Admin',
          },
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    res.status(200).json({
      success: true,
      message: `Sales targets for ${targetMonth} updated successfully`,
      data: updated,
    });
  } catch (error) {
    console.error('Error in updateSalesTargets:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to update sales targets' });
  }
};
