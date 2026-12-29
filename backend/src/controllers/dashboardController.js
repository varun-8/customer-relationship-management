const { shiftScope } = require('../utils/shifts');
const Customer = require('../models/Customer');
const DailyKPI = require('../models/DailyKPI');
const LostSale = require('../models/LostSale');
const SalesTarget = require('../models/SalesTarget');
const YearlyTarget = require('../models/YearlyTarget');
const User = require('../models/User');
const { normalizeStaff } = require('../utils/staff');
const { buildWinBackSummary, monthRange, yearRange } = require('../utils/winBack');
const { sendServerError } = require('../utils/httpError');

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

const dayDiff = (a, b) => Math.round((new Date(`${a}T00:00:00`) - new Date(`${b}T00:00:00`)) / 86400000);
const addDays = (str, n) => {
  const d = new Date(`${str}T00:00:00`);
  d.setDate(d.getDate() + n);
  return localDateString(d);
};
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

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
    orderDate: isDay(d.orderDate) ? d.orderDate : d.entryDate || toDateString(c.createdAt),
    temperature: d.leadTemperature || d.temperature,
    entryDate: d.entryDate || (c.createdAt ? toDateString(c.createdAt) : toDateString(new Date())),
    quotationValue: Number(d.quotationValue) || Number(d.orderValue) || Number(d.tileBudget) || 0,
    quotedValue: Number(d.quotationValue) || 0,
    orderValue: Number(d.orderValue) || 0,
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
    const [allCustomers, rawKpis, allLostSales, rawPrev] = await Promise.all([
      Customer.find({ status: { $ne: 'archived' } }).select('-notes -updatedBy').lean(),
      DailyKPI.find({ dateString: { $regex: `^${targetMonth}` } }).lean(),
      LostSale.find({ dateString: { $regex: `^${targetMonth}` }, status: { $ne: 'win_back' } }).lean(),
      DailyKPI.find({ dateString: { $regex: `^${prevMonth}` } }).lean(),
    ]);

    const { sheets: allKpis, covers } = shiftScope(rawKpis);
    const { sheets: prevKpis, covers: prevCovers } = shiftScope(rawPrev);
    // Accumulators for the smarter-dashboard widgets
    const daysInMonth = daysInMonthOf(targetMonth);
    const dayBuckets = {}; // 'YYYY-MM-DD' -> { sales, orders, walkins }
    for (let i = 1; i <= daysInMonth; i += 1) {
      dayBuckets[`${targetMonth}-${pad2(i)}`] = { sales: 0, orders: 0, walkins: 0, kSales: 0, kOrders: 0, kWalkins: 0 };
    }
    const statusMap = {}; // open pipeline by status
    const sourceMap = Object.create(null); // lead source performance for target month
    const openDeals = [];
    const prev = { converted: 0, sales: 0, orders: 0, walkins: 0, quotes: 0 };
    const typeMap = Object.create(null); // this month's leads by customer type
    const cohortStatus = {}; // this month's leads by current stage
    const prevDaySales = {}; // DD -> sales in the previous month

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

      // Saved shifts cover one person and day. Only uncovered bookings contribute CRM sales.
      staffMap[name] = {
        staff: name,
        target: targetVal,
        targetDisabled: isTargetDisabled,
        crmSales: 0, crmQuotes: 0, crmOrders: 0, visits: 0, converted: 0,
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

      const won = c.status === 'Order Confirmed';
      const bookedMonth = won ? c.orderDate.slice(0, 7) : null;
      const person = staffFor(c.salesperson);
      if (isThisMonth || bookedMonth === targetMonth) {
        const src = c.leadSource || 'Unknown';
        const typ = c.customerType || 'Other';
        const source = sourceMap[src] ||= { source: src, leads: 0, orders: 0, revenue: 0 };
        const type = typeMap[typ] ||= { type: typ, leads: 0, quotes: 0, orders: 0, revenue: 0 };

        // Funnel counts follow the visit cohort, even when the order comes later.
        if (isThisMonth) {
          if (dayBuckets[c.entryDate]) dayBuckets[c.entryDate].walkins += 1;
          source.leads += 1;
          type.leads += 1;
          cohortStatus[c.status] = (cohortStatus[c.status] || 0) + 1;
          monthWalkinsCount += 1;
          if (person) {
            person.visits += 1;
            if (won) person.converted += 1;
          }
          if (IS_QUOTE(c)) {
            monthQuotesCount += 1;
            type.quotes += 1;
            if (person) person.crmQuotes += 1;
          }
          if (won) {
            source.orders += 1;
            type.orders += 1;
          }
        }

        if (bookedMonth === targetMonth) {
          const val = c.orderValue;

          source.revenue += val;
          type.revenue += val;
          const covered = covers(c.orderDate, c.salesperson);
          if (!covered) {
            monthOrdersCount += 1;
            monthActualSales += val;
          }
          const bucket = !covered && dayBuckets[c.orderDate];
          if (bucket) {
            bucket.orders += 1;
            bucket.sales += val;
          }
          if (person && !covered) {
            person.crmSales += val;
            person.crmOrders += 1;
          }
          recentDealWins.push({
            customerId: c.customerId, customerName: c.customerName, phone: c.phone,
            orderValue: val, salesperson: c.salesperson, customerType: c.customerType,
            leadSource: c.leadSource, date: c.orderDate,
          });
        }
      }

      if (cMonth === prevMonth) {
        prev.walkins += 1;
        if (won) prev.converted += 1;
        if (IS_QUOTE(c)) prev.quotes += 1;
      }
      if (bookedMonth === prevMonth && !prevCovers(c.orderDate, c.salesperson)) {
        prev.orders += 1;
        prev.sales += c.orderValue;
        const dd = c.orderDate.slice(8, 10);
        prevDaySales[dd] = (prevDaySales[dd] || 0) + c.orderValue;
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
          temperature: c.temperature,
          nextFollowUp: c.nextFollowUp,
          requirement: c.requirement,
          customerType: c.customerType,
          entryDate: c.entryDate,
        });

        // Hot Pipeline: Deals in Negotiation stage or budget >= 1 Lakh
        if (c.temperature ? c.temperature === 'Hot' : c.status === 'Negotiation' || dealVal >= 100000) {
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

    // Combine saved shifts with uncovered CRM bookings
    const kpiTotalSales = allKpis.reduce((acc, k) => acc + (Number(k.salesValue) || 0), 0);
    const kpiTotalOrders = allKpis.reduce((acc, k) => acc + (Number(k.ordersCount) || 0), 0);
    const kpiTotalVisits = allKpis.reduce((acc, k) => acc + (Number(k.walkins?.visits) || 0), 0);
    const kpiTotalQuotes = allKpis.reduce((acc, k) => acc + (Number(k.walkins?.quotes) || 0), 0);

    const finalActualSales = monthActualSales + kpiTotalSales;
    const finalOrdersCount = monthOrdersCount + kpiTotalOrders;
    const finalWalkinsCount = Math.max(monthWalkinsCount, kpiTotalVisits);
    const finalQuotesCount = Math.max(monthQuotesCount, kpiTotalQuotes);

    // Daily trend uses the same booking scope as monthly totals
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
        sales: b.sales + b.kSales,
        orders: b.orders + b.kOrders,
        walkins: Math.max(b.walkins, b.kWalkins),
      };
    });

    // Previous month follows the same coverage rule
    const prevKpiSales = prevKpis.reduce((a, k) => a + (Number(k.salesValue) || 0), 0);
    const prevKpiOrders = prevKpis.reduce((a, k) => a + (Number(k.ordersCount) || 0), 0);
    const prevKpiVisits = prevKpis.reduce((a, k) => a + (Number(k.walkins?.visits) || 0), 0);
    const prevKpiQuotes = prevKpis.reduce((a, k) => a + (Number(k.walkins?.quotes) || 0), 0);
    const previous = {
      month: prevMonth,
      actualSales: prev.sales + prevKpiSales,
      orders: prev.orders + prevKpiOrders,
      walkins: Math.max(prev.walkins, prevKpiVisits),
      quotations: Math.max(prev.quotes, prevKpiQuotes),
    };
    previous.conversionRate = prev.walkins > 0 ? Number(((prev.converted / prev.walkins) * 100).toFixed(1)) : 0;

    // Compute Rates
    const salesTarget = targetDoc.showroomTarget || 2500000;
    const achievementPercent = salesTarget > 0 ? Number(((finalActualSales / salesTarget) * 100).toFixed(1)) : 0;

    const convertedVisits = cohortStatus['Order Confirmed'] || 0;
    const conversionRate = monthWalkinsCount ? Number((100 * convertedVisits / monthWalkinsCount).toFixed(1)) : 0;

    const quoteRate = finalWalkinsCount > 0 ? Number(((finalQuotesCount / finalWalkinsCount) * 100).toFixed(1)) : 0;
    const averageBillValue = finalOrdersCount > 0 ? Math.round(finalActualSales / finalOrdersCount) : 0;

    // 4. Compile Salesperson Performance Matrix
    const salespersonPerformance = Object.values(staffMap).map((s) => {
      const sales = s.crmSales + s.kpiSales;
      const quotes = Math.max(s.crmQuotes, s.kpiQuotes);
      const orders = s.crmOrders + s.kpiOrders;
      const isOff = s.targetDisabled || s.target <= 0;
      const staffTarget = isOff ? 0 : s.target;
      const achieved = staffTarget > 0 ? Number(((sales / staffTarget) * 100).toFixed(1)) : 0;
      const conversion = s.visits ? Number((100 * s.converted / s.visits).toFixed(1)) : 0;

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

    // ---- Deep-dive data for the dashboard detail views ----
    const repName = (n) => {
      const person = staffFor(n);
      if (person) return person.staff;
      return String(n || '').replace(/\s*\(.*?\)\s*/g, ' ').trim() || 'Unassigned';
    };
    const sumBy = (arr, f) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);
    const groupBy = (arr, keyFn, init, add) => {
      const m = {};
      arr.forEach((x) => {
        const k = keyFn(x);
        if (!m[k]) m[k] = init(k);
        add(m[k], x);
      });
      return Object.values(m);
    };

    const overdueBuckets = [
      { label: '1-3 days', min: 1, max: 3, count: 0, value: 0 },
      { label: '4-7 days', min: 4, max: 7, count: 0, value: 0 },
      { label: '8-14 days', min: 8, max: 14, count: 0, value: 0 },
      { label: '15+ days', min: 15, max: Infinity, count: 0, value: 0 },
    ];
    overdueFollowupList.forEach((o) => {
      const b = overdueBuckets.find((x) => o.daysOverdue >= x.min && o.daysOverdue <= x.max);
      if (b) { b.count += 1; b.value += o.quotationValue || 0; }
    });
    const upcoming = [];
    for (let i = 0; i < 7; i += 1) {
      const date = addDays(todayStr, i);
      const rows = openDeals.filter((d) => d.nextFollowUp === date);
      upcoming.push({ date, count: rows.length, value: sumBy(rows, (r) => r.quotationValue) });
    }
    const followupByStaff = groupBy(
      openDeals,
      (d) => repName(d.salesperson),
      (k) => ({ staff: k, overdue: 0, upcoming: 0, unscheduled: 0, overdueValue: 0 }),
      (row, d) => {
        if (!d.nextFollowUp) row.unscheduled += 1;
        else if (d.nextFollowUp < todayStr) { row.overdue += 1; row.overdueValue += d.quotationValue || 0; }
        else row.upcoming += 1;
      }
    ).sort((a, b) => b.overdue - a.overdue || b.upcoming - a.upcoming);

    const stageOrder = ['New Lead', 'Newly Contacted', 'Follow-up', 'Quotation', 'Negotiation', 'Future Requirement'];
    const pipelineByStage = Object.values(statusMap).sort((a, b) => {
      const ia = stageOrder.indexOf(a.status);
      const ib = stageOrder.indexOf(b.status);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    const agingBuckets = [
      { label: '0-7 days', min: 0, max: 7, count: 0, value: 0 },
      { label: '8-30 days', min: 8, max: 30, count: 0, value: 0 },
      { label: '31-60 days', min: 31, max: 60, count: 0, value: 0 },
      { label: '60+ days', min: 61, max: Infinity, count: 0, value: 0 },
    ];
    openDeals.forEach((d) => {
      if (!isDay(d.entryDate)) return;
      const age = Math.max(0, dayDiff(todayStr, d.entryDate));
      const b = agingBuckets.find((x) => age >= x.min && age <= x.max);
      if (b) { b.count += 1; b.value += d.quotationValue || 0; }
    });
    const isHot = (d) => d.temperature ? d.temperature === 'Hot' : d.status === 'Negotiation' || (d.quotationValue || 0) >= 100000;
    const sortedDeals = [...openDeals].sort((a, b) => b.quotationValue - a.quotationValue);
    const top5Value = sumBy(sortedDeals.slice(0, 5), (d) => d.quotationValue);

    const winsSorted = [...recentDealWins].sort((a, b) => b.orderValue - a.orderValue);
    const bestDay = dailyTrend.reduce((best, d) => (d.sales > (best ? best.sales : 0) ? d : best), null);
    const previousDaily = Array.from({ length: daysInMonthOf(prevMonth) }, (_, i) => {
      const dd = pad2(i + 1);
      const kpiDay = prevKpis.filter((k) => k.dateString === `${prevMonth}-${dd}`).reduce((a, k) => a + (Number(k.salesValue) || 0), 0);
      return { day: i + 1, sales: (prevDaySales[dd] || 0) + kpiDay };
    });

    const insights = {
      revenue: {
        byType: Object.values(typeMap).filter((t) => t.revenue > 0).sort((a, b) => b.revenue - a.revenue),
        topWins: winsSorted.slice(0, 8),
        bestDay: bestDay && bestDay.sales > 0 ? { date: bestDay.date, sales: bestDay.sales } : null,
        activeDays: dailyTrend.filter((d) => d.sales > 0).length,
        previousDaily,
      },
      funnel: {
        byType: Object.values(typeMap).sort((a, b) => b.leads - a.leads),
        cohortStatus: Object.entries(cohortStatus).map(([status, count]) => ({ status, count })).sort((a, b) => b.count - a.count),
      },
      followups: {
        dueToday: openDeals.filter((d) => d.nextFollowUp === todayStr).length,
        unscheduled: openDeals.filter((d) => !d.nextFollowUp).length,
        overdueValue: sumBy(overdueFollowupList, (o) => o.quotationValue),
        overdueBuckets: overdueBuckets.map(({ label, count, value }) => ({ label, count, value })),
        upcoming,
        byStaff: followupByStaff,
        overdueList: overdueFollowupList.slice(0, 12),
      },
      pipeline: {
        openDeals: openDeals.length,
        byStage: pipelineByStage,
        byStaff: groupBy(
          openDeals,
          (d) => repName(d.salesperson),
          (k) => ({ staff: k, count: 0, value: 0, hot: 0 }),
          (row, d) => { row.count += 1; row.value += d.quotationValue || 0; if (isHot(d)) row.hot += d.quotationValue || 0; }
        ).sort((a, b) => b.value - a.value),
        byType: groupBy(
          openDeals,
          (d) => d.customerType || 'Other',
          (k) => ({ type: k, count: 0, value: 0 }),
          (row, d) => { row.count += 1; row.value += d.quotationValue || 0; }
        ).sort((a, b) => b.value - a.value),
        aging: agingBuckets.map(({ label, count, value }) => ({ label, count, value })),
        topDeals: sortedDeals.slice(0, 10).map((d) => ({ ...d, hot: isHot(d) })),
        top5Share: totalPipelineValue > 0 ? Number(((top5Value / totalPipelineValue) * 100).toFixed(1)) : 0,
        unquoted: openDeals.filter((d) => !d.quotationValue).length,
      },
    };

    const winBack = await buildWinBackSummary(monthRange(targetMonth));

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
          convertedVisits,
          crmVisits: monthWalkinsCount,
          crmQuotes: monthQuotesCount,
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
        insights,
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
        winBack,
        lostSalesSummary: {
          totalLostDeals: allLostSales.length,
          totalLostValue: allLostSales.reduce((acc, s) => acc + (Number(s.quoteValue) || 0), 0),
        },
      },
    });
  } catch (error) {
    console.error('Error in getDashboardMetrics:', error);
    return sendServerError(res, error, 'getDashboardMetrics', 'Failed to compute dashboard metrics.');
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
    return sendServerError(res, error, 'updateSalesTargets', 'Failed to update sales targets.');
  }
};

// ---------------------------------------------------------------------------
// Yearly dashboard
// ---------------------------------------------------------------------------
const isValidYear = (y) => typeof y === 'string' && /^\d{4}$/.test(y) && Number(y) >= 2000 && Number(y) <= 2100;
const DEFAULT_MONTHLY_TARGET = 2500000;
const cleanStaffName = (n) => String(n || '').replace(/\s*\(.*?\)\s*/g, ' ').trim() || 'Unassigned';

/**
 * Month-by-month totals for one year. Same rule as the monthly dashboard: for each month the
 * larger of the CRM-derived figure and the staff-entered daily KPI figure is used.
 */
const buildYearMonths = (year, customers, kpis, lostSales, covers) => {
  const months = Array.from({ length: 12 }, (_, i) => ({
    month: `${year}-${pad2(i + 1)}`,
    crm: { sales: 0, orders: 0, walkins: 0, quotes: 0 },
    kpi: { sales: 0, orders: 0, walkins: 0, quotes: 0 },
    lostValue: 0,
    lostDeals: 0,
  }));
  const slot = (str) => {
    const idx = Number(String(str || '').substring(5, 7)) - 1;
    return idx >= 0 && idx < 12 ? months[idx] : null;
  };

  customers.forEach((c) => {
    if (c.entryDate.startsWith(year + '-')) {
      const m = slot(c.entryDate);
      if (m) {
        m.crm.walkins += 1;
        if (IS_QUOTE(c)) m.crm.quotes += 1;
      }
    }
    if (c.status === 'Order Confirmed' && c.orderDate.startsWith(year + '-') && !covers(c.orderDate, c.salesperson)) {
      const m = slot(c.orderDate);
      if (!m) return;
      m.crm.orders += 1;
      m.crm.sales += c.orderValue;
    }
  });
  kpis.forEach((k) => {
    if (!String(k.dateString || '').startsWith(`${year}-`)) return;
    const m = slot(k.dateString);
    if (!m) return;
    m.kpi.sales += Number(k.salesValue) || 0;
    m.kpi.orders += Number(k.ordersCount) || 0;
    m.kpi.walkins += Number(k.walkins?.visits) || 0;
    m.kpi.quotes += Number(k.walkins?.quotes) || 0;
  });
  lostSales.forEach((l) => {
    if (!String(l.dateString || '').startsWith(`${year}-`)) return;
    const m = slot(l.dateString);
    if (!m) return;
    m.lostDeals += 1;
    m.lostValue += Number(l.quoteValue) || 0;
  });

  return months.map((m) => ({
    month: m.month,
    sales: m.crm.sales + m.kpi.sales,
    orders: m.crm.orders + m.kpi.orders,
    walkins: Math.max(m.crm.walkins, m.kpi.walkins),
    quotes: Math.max(m.crm.quotes, m.kpi.quotes),
    lostValue: m.lostValue,
    lostDeals: m.lostDeals,
  }));
};

const sumField = (arr, f) => arr.reduce((a, x) => a + (Number(x[f]) || 0), 0);

/**
 * GET /api/dashboard/yearly?year=YYYY
 */
exports.getYearlyDashboard = async (req, res) => {
  try {
    const todayStr = toDateString(new Date());
    const currentYear = todayStr.substring(0, 4);
    const year = req.query.year || currentYear;
    if (!isValidYear(year)) {
      return res.status(400).json({ success: false, message: 'Invalid year. Use YYYY (for example 2026).' });
    }
    const prevYear = String(Number(year) - 1);
    const yearRegex = `^(${year}|${prevYear})-`;

    const [customerDocs, rawKpis, lostSales, monthTargetDocs, yearlyDoc] = await Promise.all([
      Customer.find({ status: { $ne: 'archived' } }).select('-notes -updatedBy').lean(),
      DailyKPI.find({ dateString: { $regex: yearRegex } }).lean(),
      LostSale.find({ dateString: { $regex: yearRegex }, status: { $ne: 'win_back' } }).lean(),
      SalesTarget.find({ month: { $regex: `^${year}-` } }).select('month showroomTarget').lean(),
      YearlyTarget.findOne({ year }).lean(),
    ]);
    const customers = customerDocs.map(extractCustomerData);

    const { sheets: kpis, covers } = shiftScope(rawKpis);
    const months = buildYearMonths(year, customers, kpis, lostSales, covers);
    const prevMonths = buildYearMonths(prevYear, customers, kpis, lostSales, covers);

    // Targets: each month falls back to the default, exactly like the monthly dashboard does
    const targetByMonth = {};
    monthTargetDocs.forEach((d) => { targetByMonth[d.month] = Number(d.showroomTarget) || 0; });
    months.forEach((m) => {
      m.target = targetByMonth[m.month] !== undefined ? targetByMonth[m.month] : DEFAULT_MONTHLY_TARGET;
      m.targetIsDefault = targetByMonth[m.month] === undefined;
    });
    const monthlyTargetSum = sumField(months, 'target');
    const hasCustomTarget = Boolean(yearlyDoc);
    const target = hasCustomTarget ? Number(yearlyDoc.target) || 0 : monthlyTargetSum;

    const sales = sumField(months, 'sales');
    const orders = sumField(months, 'orders');
    const walkins = sumField(months, 'walkins');
    const quotes = sumField(months, 'quotes');
    const lostValue = sumField(months, 'lostValue');
    const lostDeals = sumField(months, 'lostDeals');
    const rate = (a, b) => (b > 0 ? Number(((a / b) * 100).toFixed(1)) : 0);

    const prevSales = sumField(prevMonths, 'sales');
    const prevOrders = sumField(prevMonths, 'orders');
    const prevWalkins = sumField(prevMonths, 'walkins');

    // Pace & projection
    const isCurrentYear = year === currentYear;
    const isPastYear = year < currentYear;
    const monthNow = Number(todayStr.substring(5, 7));
    const remaining = Math.max(0, target - sales);
    let projected = null;
    let requiredPerMonth = 0;
    let monthsLeft = 0;
    if (isCurrentYear) {
      const start = new Date(Number(year), 0, 1);
      const dayOfYear = Math.floor((new Date(`${todayStr}T00:00:00`) - start) / 86400000) + 1;
      const daysInYear = Math.round((new Date(Number(year) + 1, 0, 1) - start) / 86400000);
      projected = dayOfYear >= 15 ? Math.round((sales / dayOfYear) * daysInYear) : null;
      monthsLeft = 12 - (monthNow - 1);
      requiredPerMonth = monthsLeft > 0 ? Math.round(remaining / monthsLeft) : 0;
    }
    const bestMonth = months.reduce((b, m) => (m.sales > (b ? b.sales : 0) ? m : b), null);

    // Breakdowns from this year's leads
    const yearLeads = customers.filter((c) => String(c.entryDate || '').startsWith(`${year}-`));
    const group = (rows, keyFn, init, add) => {
      const map = {};
      rows.forEach((r) => {
        const k = keyFn(r);
        if (!map[k]) map[k] = init(k);
        add(map[k], r);
      });
      return Object.values(map);
    };
    const won = (c) => c.status === 'Order Confirmed';
    const booked = (c) => won(c) && c.orderDate.startsWith(year + '-');
    const yearActivity = customers.filter((c) => c.entryDate.startsWith(year + '-') || booked(c));
    const addActivity = (row, c) => {
      if (c.entryDate.startsWith(year + '-')) {
        row.leads += 1;
        if (won(c)) row.orders += 1;
      }
      if (booked(c)) row.revenue += c.orderValue;
    };
    const priorVisits = customers.filter((c) => c.entryDate.startsWith(prevYear + '-'));
    const byType = group(
      yearActivity,
      (c) => c.customerType || 'Other',
      (k) => ({ type: k, leads: 0, orders: 0, revenue: 0 }),
      addActivity
    ).sort((a, b) => b.revenue - a.revenue || b.leads - a.leads);
    const bySource = group(
      yearActivity,
      (c) => c.leadSource || 'Unknown',
      (k) => ({ source: k, leads: 0, orders: 0, revenue: 0 }),
      addActivity
    ).sort((a, b) => b.revenue - a.revenue || b.leads - a.leads);

    // Staff sales combine submitted sheets and uncovered bookings
    const staffMap = {};
    const staffRow = (name) => {
      if (!staffMap[name]) staffMap[name] = { staff: name, crmSales: 0, crmOrders: 0, kpiSales: 0, kpiOrders: 0 };
      return staffMap[name];
    };
    customers.filter(c => booked(c) && !covers(c.orderDate, c.salesperson)).forEach((c) => {
      const r = staffRow(cleanStaffName(c.salesperson));
      r.crmSales += c.orderValue || 0;
      r.crmOrders += 1;
    });
    kpis.forEach((k) => {
      if (!String(k.dateString || '').startsWith(`${year}-`) || !k.staffName) return;
      const r = staffRow(cleanStaffName(k.staffName));
      r.kpiSales += Number(k.salesValue) || 0;
      r.kpiOrders += Number(k.ordersCount) || 0;
    });
    const staff = Object.values(staffMap)
      .map((r) => ({ staff: r.staff, sales: r.crmSales + r.kpiSales, orders: r.crmOrders + r.kpiOrders }))
      .filter((r) => r.sales > 0 || r.orders > 0)
      .sort((a, b) => b.sales - a.sales);

    const yearLost = lostSales.filter((l) => String(l.dateString || '').startsWith(`${year}-`));
    const lostReasons = group(
      yearLost,
      (l) => l.lostReason || 'Unspecified',
      (k) => ({ reason: k, count: 0, value: 0 }),
      (row, l) => { row.count += 1; row.value += Number(l.quoteValue) || 0; }
    ).sort((a, b) => b.value - a.value).slice(0, 6);
    const competitors = group(
      yearLost.filter((l) => l.competitor),
      (l) => String(l.competitor).trim(),
      (k) => ({ competitor: k, count: 0, value: 0 }),
      (row, l) => { row.count += 1; row.value += Number(l.quoteValue) || 0; }
    ).sort((a, b) => b.value - a.value).slice(0, 6);

    const winBack = await buildWinBackSummary(yearRange(year));

    res.status(200).json({
      success: true,
      data: {
        year,
        prevYear,
        isCurrentYear,
        isPastYear,
        isFutureYear: year > currentYear,
        monthNow: isCurrentYear ? monthNow : null,
        kpi: {
          sales,
          orders,
          walkins,
          quotes,
          conversionRate: rate(yearLeads.filter(won).length, yearLeads.length),
          avgOrderValue: orders > 0 ? Math.round(sales / orders) : 0,
          lostValue,
          lostDeals,
          target,
          targetSource: hasCustomTarget ? 'custom' : 'monthly-sum',
          monthlyTargetSum,
          achievementPercent: target > 0 ? Number(((sales / target) * 100).toFixed(1)) : 0,
          remaining,
          projected,
          requiredPerMonth,
          monthsLeft,
          bestMonth: bestMonth && bestMonth.sales > 0 ? { month: bestMonth.month, sales: bestMonth.sales } : null,
        },
        previous: {
          year: prevYear,
          sales: prevSales,
          orders: prevOrders,
          walkins: prevWalkins,
          conversionRate: rate(priorVisits.filter(won).length, priorVisits.length),
          lostValue: sumField(prevMonths, 'lostValue'),
        },
        months,
        previousMonths: prevMonths.map((m) => ({ month: m.month, sales: m.sales })),
        byType,
        bySource,
        staff,
        lostReasons,
        competitors,
        winBack,
      },
    });
  } catch (error) {
    console.error('Error in getYearlyDashboard:', error);
    return sendServerError(res, error, 'getYearlyDashboard', 'Failed to load yearly dashboard.');
  }
};

/**
 * PUT /api/dashboard/yearly-target   { year, target }  or  { year, reset: true }
 * Sets the annual showroom revenue target. "reset" removes it so the sum of the monthly targets applies again.
 */
exports.updateYearlyTarget = async (req, res) => {
  try {
    const { year, target, reset } = req.body || {};
    if (!isValidYear(String(year || ''))) {
      return res.status(400).json({ success: false, message: 'Year must look like 2026' });
    }
    if (reset === true) {
      await YearlyTarget.deleteOne({ year: String(year) });
      return res.status(200).json({ success: true, message: `Annual target for ${year} reset to the sum of monthly targets` });
    }
    const amount = Number(target);
    if (target === undefined || target === null || target === '' || !Number.isFinite(amount) || amount <= 0 || amount > 1e12) {
      return res.status(400).json({ success: false, message: 'Enter an annual target greater than zero' });
    }
    const saved = await YearlyTarget.findOneAndUpdate(
      { year: String(year) },
      { $set: { year: String(year), target: amount, updatedBy: { userId: req.user?._id, name: req.user?.name || 'Admin' } } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    res.status(200).json({ success: true, message: `Annual target for ${year} saved`, data: saved });
  } catch (error) {
    console.error('Error in updateYearlyTarget:', error);
    return sendServerError(res, error, 'saveYearlyTarget', 'Failed to save annual target.');
  }
};

/**
 * Lightweight endpoint for the top bar Target Progress pill (avoids full dashboard aggregation on every tab).
 * GET /api/dashboard/target-progress
 */
exports.getTargetProgress = async (req, res) => {
  try {
    const targetMonth = req.query.month && isValidMonth(req.query.month)
      ? req.query.month
      : toDateString(new Date()).substring(0, 7);

    const [targetDoc, monthCustomers, monthKpis] = await Promise.all([
      SalesTarget.findOne({ month: targetMonth }).select('showroomTarget').lean(),
      Customer.find({ status: { $ne: 'archived' } }).select('data status createdAt').lean(),
      DailyKPI.find({ dateString: { $regex: `^${targetMonth}` } }).select('salesValue staffName dateString updatedAt').lean(),
    ]);

    const { sheets, covers } = shiftScope(monthKpis);
    let monthCrmSales = 0;
    for (const doc of monthCustomers) {
      const c = extractCustomerData(doc);
      if (c.orderDate.substring(0, 7) === targetMonth && c.status === 'Order Confirmed' && !covers(c.orderDate, c.salesperson)) {
        monthCrmSales += c.orderValue || 0;
      }
    }
    const kpiSales = sheets.reduce((sum, k) => sum + (Number(k.salesValue) || 0), 0);
    const actualSales = monthCrmSales + kpiSales;
    const salesTarget = targetDoc?.showroomTarget ?? 2500000;

    res.status(200).json({
      success: true,
      data: {
        month: targetMonth,
        actualSales,
        salesTarget,
      },
    });
  } catch (error) {
    console.error('Error in getTargetProgress:', error);
    return sendServerError(res, error, 'getTargetProgress', 'Failed to load target progress.');
  }
};
