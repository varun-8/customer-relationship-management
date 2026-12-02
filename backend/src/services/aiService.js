const SystemSetting = require('../models/SystemSetting');

/**
 * Get active AI Provider ('openai' or 'gemini')
 */
async function getAiProvider() {
  try {
    const setting = await SystemSetting.findOne({ key: 'aiProvider' });
    if (setting && setting.value && String(setting.value).trim()) {
      return String(setting.value).trim().toLowerCase();
    }
    const openAiKey = await getOpenAiApiKey();
    if (openAiKey) return 'openai';
  } catch (err) {
    console.warn('Could not read aiProvider from SystemSetting:', err.message);
  }
  return 'gemini';
}

/**
 * Get active OpenAI API Key
 */
async function getOpenAiApiKey() {
  try {
    const setting = await SystemSetting.findOne({ key: 'openaiApiKey' });
    if (setting && setting.value && String(setting.value).trim()) {
      return String(setting.value).trim();
    }
  } catch (err) {
    console.warn('Could not read openaiApiKey from SystemSetting:', err.message);
  }
  return process.env.OPENAI_API_KEY || null;
}

/**
 * Get active OpenAI Model
 */
async function getOpenAiModel() {
  try {
    const setting = await SystemSetting.findOne({ key: 'openaiModel' });
    if (setting && setting.value && String(setting.value).trim()) {
      return String(setting.value).trim();
    }
  } catch (err) {
    console.warn('Could not read openaiModel from SystemSetting:', err.message);
  }
  return 'gpt-4o-mini';
}

/**
 * Test an OpenAI API key
 */
async function testOpenAiApiKey(apiKey, model = 'gpt-4o-mini') {
  if (!apiKey || !String(apiKey).trim()) {
    throw new Error('OpenAI API Key is empty or invalid.');
  }

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey.trim()}`,
    },
    body: JSON.stringify({
      model: model.trim() || 'gpt-4o-mini',
      messages: [{ role: 'user', content: 'Say hello.' }],
      max_tokens: 10,
    }),
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    const message =
      errorData?.error?.message ||
      `OpenAI API returned HTTP ${res.status}: ${res.statusText}`;
    throw new Error(message);
  }

  return { success: true, message: 'OpenAI (ChatGPT) API Key verified successfully!' };
}

/**
 * Get active Gemini API Key from database or environment fallback
 */
async function getGeminiApiKey() {
  try {
    const setting = await SystemSetting.findOne({ key: 'geminiApiKey' });
    if (setting && setting.value && String(setting.value).trim()) {
      return String(setting.value).trim();
    }
  } catch (err) {
    console.warn('Could not read geminiApiKey from SystemSetting:', err.message);
  }
  return process.env.GEMINI_API_KEY || null;
}

/**
 * Get active Gemini Model
 */
async function getGeminiModel() {
  try {
    const setting = await SystemSetting.findOne({ key: 'geminiModel' });
    if (setting && setting.value && String(setting.value).trim()) {
      return String(setting.value).trim();
    }
  } catch (err) {
    console.warn('Could not read geminiModel from SystemSetting:', err.message);
  }
  return 'gemini-1.5-flash';
}

/**
 * Test a Gemini API key
 */
async function testApiKey(apiKey, model = 'gemini-1.5-flash') {
  if (!apiKey || !String(apiKey).trim()) {
    throw new Error('API Key is empty or invalid.');
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
    apiKey.trim()
  )}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: 'Hello, verify API connection.' }] }],
      generationConfig: { maxOutputTokens: 20 },
    }),
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    const message =
      errorData?.error?.message ||
      `Gemini API returned HTTP ${res.status}: ${res.statusText}`;
    throw new Error(message);
  }

  return { success: true, message: 'Gemini API Key verified successfully!' };
}

/**
 * Pre-process lost sales records into an aggregated statistical intelligence payload
 */
function aggregateLostSalesData(lostSales = []) {
  const totalDeals = lostSales.length;
  const totalLostValue = lostSales.reduce((sum, s) => sum + (Number(s.quoteValue) || 0), 0);
  const avgDealSize = totalDeals > 0 ? Math.round(totalLostValue / totalDeals) : 0;

  // Deal size tiers
  const dealTiers = {
    highValue: { count: 0, totalValue: 0, label: 'High-Value Project Deals (> ₹1,00,000)' },
    midValue: { count: 0, totalValue: 0, label: 'Mid-Value Residential Deals (₹35,000 - ₹1,00,000)' },
    retailValue: { count: 0, totalValue: 0, label: 'Retail / Walk-in Renovations (< ₹35,000)' },
  };

  lostSales.forEach((s) => {
    const val = Number(s.quoteValue) || 0;
    if (val >= 100000) {
      dealTiers.highValue.count += 1;
      dealTiers.highValue.totalValue += val;
    } else if (val >= 35000) {
      dealTiers.midValue.count += 1;
      dealTiers.midValue.totalValue += val;
    } else {
      dealTiers.retailValue.count += 1;
      dealTiers.retailValue.totalValue += val;
    }
  });

  // Reasons breakdown with lost revenue per reason
  const reasonMap = {};
  lostSales.forEach((s) => {
    const r = s.lostReason || 'Unspecified';
    if (!reasonMap[r]) {
      reasonMap[r] = { count: 0, totalValue: 0 };
    }
    reasonMap[r].count += 1;
    reasonMap[r].totalValue += Number(s.quoteValue) || 0;
  });
  const reasonsBreakdown = Object.entries(reasonMap)
    .map(([reason, data]) => ({
      reason,
      count: data.count,
      totalLostValue: data.totalValue,
      percentage: totalDeals > 0 ? Math.round((data.count / totalDeals) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // Competitor breakdown with price gap calculations
  const competitorMap = {};
  lostSales.forEach((s) => {
    const comp = s.competitor || 'Local Competitor';
    if (!competitorMap[comp]) {
      competitorMap[comp] = { count: 0, totalValue: 0, priceDiffs: [], priceDiffPcts: [] };
    }
    competitorMap[comp].count += 1;
    competitorMap[comp].totalValue += Number(s.quoteValue) || 0;
    if (s.priceDifference) competitorMap[comp].priceDiffs.push(Number(s.priceDifference));
    if (s.priceDiffPercentage) competitorMap[comp].priceDiffPcts.push(Number(s.priceDiffPercentage));
  });
  const competitorBreakdown = Object.entries(competitorMap)
    .map(([competitor, data]) => {
      const avgDiff =
        data.priceDiffs.length > 0
          ? Math.round(data.priceDiffs.reduce((a, b) => a + b, 0) / data.priceDiffs.length)
          : 0;
      const avgDiffPct =
        data.priceDiffPcts.length > 0
          ? (data.priceDiffPcts.reduce((a, b) => a + b, 0) / data.priceDiffPcts.length).toFixed(1)
          : null;
      return {
        competitor,
        count: data.count,
        totalValue: data.totalValue,
        avgPriceDifference: avgDiff,
        avgPriceDifferencePercentage: avgDiffPct ? `${avgDiffPct}%` : 'Not recorded',
      };
    })
    .sort((a, b) => b.count - a.count);

  // Products affected breakdown
  const productMap = {};
  lostSales.forEach((s) => {
    const prods = Array.isArray(s.products) ? s.products : [s.products || 'Tile'];
    prods.forEach((p) => {
      if (!productMap[p]) {
        productMap[p] = { count: 0, totalValue: 0 };
      }
      productMap[p].count += 1;
      productMap[p].totalValue += Number(s.quoteValue) || 0;
    });
  });
  const productBreakdown = Object.entries(productMap)
    .map(([product, data]) => ({
      product,
      dealsAffected: data.count,
      totalLostValue: data.totalValue,
      shareOfLostRevenue: totalLostValue > 0 ? `${Math.round((data.totalValue / totalLostValue) * 100)}%` : '0%',
    }))
    .sort((a, b) => b.totalLostValue - a.totalLostValue);

  // Salesperson loss distribution
  const salespersonMap = {};
  lostSales.forEach((s) => {
    const sp = s.salesperson || 'Unassigned';
    if (!salespersonMap[sp]) {
      salespersonMap[sp] = { count: 0, totalValue: 0, topReasons: {} };
    }
    salespersonMap[sp].count += 1;
    salespersonMap[sp].totalValue += Number(s.quoteValue) || 0;
    const r = s.lostReason || 'Other';
    salespersonMap[sp].topReasons[r] = (salespersonMap[sp].topReasons[r] || 0) + 1;
  });
  const salespersonStats = Object.entries(salespersonMap)
    .map(([salesperson, data]) => {
      const topR = Object.entries(data.topReasons).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Pricing';
      return {
        salesperson,
        lostDeals: data.count,
        lostRevenue: data.totalValue,
        primaryDropReason: topR,
      };
    })
    .sort((a, b) => b.lostRevenue - a.lostRevenue);

  // Overall Price Difference metrics
  const allPriceDiffs = lostSales.map((s) => Number(s.priceDifference)).filter((v) => v > 0);
  const avgOverallPriceGap =
    allPriceDiffs.length > 0
      ? Math.round(allPriceDiffs.reduce((a, b) => a + b, 0) / allPriceDiffs.length)
      : 0;

  // Lost deals by customer type (e.g. Architect, Contractor, Retail)
  const lostCustomerTypeMap = {};
  lostSales.forEach((s) => {
    const ct = s.customerType || 'Direct Client';
    if (!lostCustomerTypeMap[ct]) {
      lostCustomerTypeMap[ct] = { count: 0, totalValue: 0 };
    }
    lostCustomerTypeMap[ct].count += 1;
    lostCustomerTypeMap[ct].totalValue += Number(s.quoteValue) || 0;
  });
  const lostByCustomerType = Object.entries(lostCustomerTypeMap)
    .map(([customerType, data]) => ({
      customerType,
      count: data.count,
      totalLostValue: data.totalValue,
      sharePct: totalLostValue > 0 ? `${Math.round((data.totalValue / totalLostValue) * 100)}%` : '0%',
    }))
    .sort((a, b) => b.totalLostValue - a.totalLostValue);

  // Extract qualitative feedback themes without personal info, prioritized by deal value descending
  const qualitativeFeedback = lostSales
    .filter((s) => s.notes && String(s.notes).trim().length > 3)
    .sort((a, b) => (Number(b.quoteValue) || 0) - (Number(a.quoteValue) || 0))
    .slice(0, 35)
    .map((s) => {
      const val = Number(s.quoteValue) || 0;
      const sanitized = s.notes.trim().replace(/\b\d{10}\b/g, '[phone]');
      return val > 0 ? `[₹${val.toLocaleString('en-IN')}] ${sanitized}` : sanitized;
    });

  return {
    totalDeals,
    totalLostValue,
    avgDealSize,
    dealTiers,
    topLostReason: reasonsBreakdown[0]?.reason || 'Pricing',
    topCompetitor: competitorBreakdown[0]?.competitor || 'Local Competitors',
    reasonsBreakdown,
    competitorBreakdown,
    productBreakdown,
    lostByCustomerType,
    salespersonStats,
    avgOverallPriceGap,
    qualitativeFeedback,
  };
}

/**
 * Pre-process all showroom operational collections into a compact, token-efficient intelligence payload
 */
function aggregateShowroomBusinessData({
  kpis = [],
  customers = [],
  lostSales = [],
  target = null,
  prevPeriod = null,
  prevKpis = [],
  prevLostSales = [],
  reportType = 'monthly',
  period,
}) {
  // 1. KPI aggregates (Revenue, Orders, Walkins, Quotes, Followups, Engineer Calls)
  let totalRevenue = 0;
  let totalOrders = 0;
  let totalWalkins = 0;
  let totalQuotes = 0;
  let totalFollowups = 0;
  let repeatCustomersCount = 0;
  let totalEngineerCalls = 0;
  const staffKpiMap = {};

  kpis.forEach((k) => {
    const rev = Number(k.salesValue) || 0;
    const ords = Number(k.ordersCount) || Number(k.walkins?.orders) || 0;
    const visits = Number(k.walkins?.visits) || 0;
    const quotes = Number(k.walkins?.quotes) || 0;
    const followups = Number(k.followUpsCount) || 0;
    const repeats = Number(k.oldCustomersCount) || 0;
    const engCalls = Number(k.engineerCallsCount) || (k.engineerCalls ? 1 : 0);

    totalRevenue += rev;
    totalOrders += ords;
    totalWalkins += visits;
    totalQuotes += quotes;
    totalFollowups += followups;
    repeatCustomersCount += repeats;
    totalEngineerCalls += engCalls;

    const sName = k.staffName || 'Unassigned';
    if (!staffKpiMap[sName]) {
      staffKpiMap[sName] = { visits: 0, quotes: 0, orders: 0, revenue: 0 };
    }
    staffKpiMap[sName].visits += visits;
    staffKpiMap[sName].quotes += quotes;
    staffKpiMap[sName].orders += ords;
    staffKpiMap[sName].revenue += rev;
  });

  const avgOrderValue = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;
  const visitToQuoteRate = totalWalkins > 0 ? ((totalQuotes / totalWalkins) * 100).toFixed(1) : '0.0';
  const quoteToOrderRate = totalQuotes > 0 ? ((totalOrders / totalQuotes) * 100).toFixed(1) : '0.0';
  const overallConversionRate = totalWalkins > 0 ? ((totalOrders / totalWalkins) * 100).toFixed(1) : '0.0';

  // Target comparison
  const defaultTarget = reportType === 'monthly' ? 2500000 : 30000000;
  const targetRevenue = (target && Number(target.showroomTarget)) || defaultTarget;
  const targetAchievementPct = targetRevenue > 0 ? Math.round((totalRevenue / targetRevenue) * 100) : 0;

  // 2. Customer Inquiries, Pipeline Value, Overdue Follow-ups & Product Demand
  const customerTypeMap = {};
  const customerStatusMap = {};
  const customerRequirementsMap = {};
  let openPipelineValue = 0;
  let openPipelineCount = 0;
  let overdueFollowupsCount = 0;
  const todayStr = require('../utils/date').toDateString(new Date());

  customers.forEach((c) => {
    const d = c.data || {};
    const cType = d.customerType || c.customerType || 'Retail Homeowner';
    const cStatus = d.status || c.status || 'Active';
    customerTypeMap[cType] = (customerTypeMap[cType] || 0) + 1;
    customerStatusMap[cStatus] = (customerStatusMap[cStatus] || 0) + 1;

    const lowerStatus = String(cStatus).toLowerCase();
    const isClosed =
      lowerStatus.includes('confirm') ||
      lowerStatus.includes('won') ||
      lowerStatus.includes('lost') ||
      lowerStatus.includes('drop') ||
      lowerStatus.includes('cancel');

    const estVal = Number(d.estimatedValue || d.quoteValue || d.quotationValue || 0);
    if (!isClosed) {
      openPipelineCount += 1;
      if (estVal > 0) openPipelineValue += estVal;
      if (d.nextFollowUp && String(d.nextFollowUp).substring(0, 10) < todayStr) {
        overdueFollowupsCount += 1;
      }
    }

    const reqRaw = d.requirements || d.requirement || d.products;
    const reqList = Array.isArray(reqRaw) ? reqRaw : reqRaw ? [reqRaw] : [];
    reqList.forEach((r) => {
      const label = String(r).trim();
      if (label) customerRequirementsMap[label] = (customerRequirementsMap[label] || 0) + 1;
    });
  });

  // 3. Lost Sales Breakdown (using existing helper)
  const lostSummary = aggregateLostSalesData(lostSales);

  // 4. Staff Performance merged with individual targets
  const staffTargetLookup = {};
  if (target && Array.isArray(target.staffTargets)) {
    target.staffTargets.forEach((st) => {
      if (st.staffName) staffTargetLookup[st.staffName.toLowerCase()] = Number(st.target) || 0;
    });
  }

  const staffPerformance = Object.entries(staffKpiMap).map(([name, data]) => {
    const lostByStaff = lostSales.filter((s) => s.salesperson === name);
    const lostRev = lostByStaff.reduce((sum, s) => sum + (Number(s.quoteValue) || 0), 0);
    const convPct = data.visits > 0 ? Math.round((data.orders / data.visits) * 100) : 0;
    const staffTarget = staffTargetLookup[name.toLowerCase()] || 0;
    const targetPct = staffTarget > 0 ? `${Math.round((data.revenue / staffTarget) * 100)}%` : null;
    return {
      staffName: name,
      walkinVisits: data.visits,
      quotesGiven: data.quotes,
      ordersClosed: data.orders,
      revenueGenerated: data.revenue,
      ...(staffTarget > 0 ? { targetRevenue: staffTarget, targetAchievementPct: targetPct } : {}),
      lostDeals: lostByStaff.length,
      lostRevenue: lostRev,
      conversionRate: `${convPct}%`,
    };
  });

  // 5. Previous Period Comparison (MoM / YoY delta)
  let previousPeriodComparison = null;
  if (prevPeriod && (prevKpis.length > 0 || prevLostSales.length > 0)) {
    let prevRevenue = 0;
    let prevWalkins = 0;
    let prevOrders = 0;
    prevKpis.forEach((k) => {
      prevRevenue += Number(k.salesValue) || 0;
      prevWalkins += Number(k.walkins?.visits) || 0;
      prevOrders += Number(k.ordersCount) || Number(k.walkins?.orders) || 0;
    });
    const prevLostValue = prevLostSales.reduce((s, l) => s + (Number(l.quoteValue) || 0), 0);
    const prevConv = prevWalkins > 0 ? ((prevOrders / prevWalkins) * 100).toFixed(1) : '0.0';
    const revDeltaPct = prevRevenue > 0 ? Math.round(((totalRevenue - prevRevenue) / prevRevenue) * 100) : null;
    previousPeriodComparison = {
      prevPeriod,
      prevRevenue,
      revenueDeltaPct: revDeltaPct !== null ? `${revDeltaPct >= 0 ? '+' : ''}${revDeltaPct}%` : 'N/A',
      prevWalkins,
      prevOrders,
      prevConversionRate: `${prevConv}%`,
      prevLostDeals: prevLostSales.length,
      prevLostValue,
    };
  }

  return {
    period,
    reportType,
    totalRevenue,
    totalOrders,
    avgOrderValue,
    targetRevenue,
    targetAchievementPct,
    totalWalkins,
    totalQuotes,
    totalFollowups,
    repeatCustomersCount,
    totalEngineerCalls,
    visitToQuoteRate: `${visitToQuoteRate}%`,
    quoteToOrderRate: `${quoteToOrderRate}%`,
    overallConversionRate: `${overallConversionRate}%`,
    totalCustomerInquiries: customers.length,
    openPipelineCount,
    openPipelineValue,
    overdueFollowupsCount,
    customerTypeBreakdown: customerTypeMap,
    customerStatusBreakdown: customerStatusMap,
    customerRequirements: customerRequirementsMap,
    lostSalesSummary: lostSummary,
    staffPerformance,
    previousPeriodComparison,
  };
}

const inr = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN')}`;

/**
 * Pre-computed, factual observations drawn from the aggregated data. Handing the model
 * these (instead of making it derive them) keeps the narrative accurate and focused on
 * what actually moved the numbers. Every line is a fact, never a recommendation.
 */
function buildKeySignals(summary) {
  const signals = [];
  const lost = summary.lostSalesSummary || {};
  const prev = summary.previousPeriodComparison;

  if (summary.targetRevenue > 0) {
    const gap = summary.targetRevenue - summary.totalRevenue;
    signals.push(
      gap > 0
        ? `Revenue is ${summary.targetAchievementPct}% of target; shortfall ${inr(gap)}.`
        : `Target beaten: ${summary.targetAchievementPct}% achieved, ${inr(-gap)} above target.`
    );
  }
  if (prev && prev.revenueDeltaPct !== 'N/A') {
    signals.push(`Revenue ${prev.revenueDeltaPct} vs ${prev.prevPeriod} (${inr(prev.prevRevenue)} then).`);
  }

  if (summary.totalWalkins > 0) {
    const v2q = Number(String(summary.visitToQuoteRate).replace('%', ''));
    const q2o = Number(String(summary.quoteToOrderRate).replace('%', ''));
    if (summary.totalQuotes > 0) {
      signals.push(
        v2q <= q2o
          ? `Funnel leak is at the front door: only ${summary.visitToQuoteRate} of walk-ins get a quotation (quote-to-order is ${summary.quoteToOrderRate}).`
          : `Funnel leak is at closing: ${summary.visitToQuoteRate} of walk-ins get quoted but only ${summary.quoteToOrderRate} of quotes become orders.`
      );
    } else {
      signals.push(`${summary.totalWalkins} walk-ins but no quotations were logged.`);
    }
  }

  if (summary.totalRevenue > 0 && lost.totalLostValue > 0) {
    const pct = Math.round((lost.totalLostValue / summary.totalRevenue) * 100);
    signals.push(`Lost deals (${inr(lost.totalLostValue)}) equal ${pct}% of revenue booked.`);
  }
  if (lost.totalDeals > 0 && lost.topLostReason && lost.topLostReason !== 'N/A') {
    const top = (lost.reasonsBreakdown || [])[0];
    signals.push(
      `Top loss reason is "${lost.topLostReason}"${top ? ` (${top.count} deals, ${top.percentage}% of losses, ${inr(top.totalLostValue)})` : ''}.`
    );
  }
  if (lost.topCompetitor && lost.topCompetitor !== 'N/A') {
    const c = (lost.competitorBreakdown || [])[0];
    signals.push(
      `Most deals went to "${lost.topCompetitor}"${c ? ` (${c.count} deals, ${inr(c.totalValue)}, average price gap ${inr(c.avgPriceDifference)})` : ''}.`
    );
  }

  if (summary.openPipelineCount > 0) {
    signals.push(`Open pipeline: ${summary.openPipelineCount} leads worth ${inr(summary.openPipelineValue)}.`);
    if (summary.overdueFollowupsCount > 0) {
      const share = Math.round((summary.overdueFollowupsCount / summary.openPipelineCount) * 100);
      signals.push(`${summary.overdueFollowupsCount} open leads (${share}%) are past their follow-up date.`);
    }
    const gap = summary.targetRevenue - summary.totalRevenue;
    if (gap > 0 && summary.openPipelineValue > 0) {
      signals.push(
        summary.openPipelineValue >= gap
          ? `Open pipeline (${inr(summary.openPipelineValue)}) is large enough to close the target gap (${inr(gap)}) if it converts.`
          : `Open pipeline (${inr(summary.openPipelineValue)}) is smaller than the target gap (${inr(gap)}); new leads are needed too.`
      );
    }
  }

  const staff = (summary.staffPerformance || []).filter((s) => s.walkinVisits > 0 || s.revenueGenerated > 0);
  if (staff.length > 1) {
    const byRev = [...staff].sort((a, b) => b.revenueGenerated - a.revenueGenerated);
    signals.push(
      `Staff revenue: ${byRev[0].staffName} leads with ${inr(byRev[0].revenueGenerated)}; ${byRev[byRev.length - 1].staffName} is lowest at ${inr(byRev[byRev.length - 1].revenueGenerated)}.`
    );
    const weak = staff.filter((s) => s.walkinVisits >= 5 && s.quotesGiven / s.walkinVisits < 0.4);
    if (weak.length) {
      signals.push(
        `Low quotation discipline (under 40% of visits quoted): ${weak.map((s) => s.staffName).join(', ')}.`
      );
    }
  }
  return signals;
}

/** Notes telling the model (and the reader) where the data is thin, so it does not over-claim. */
function buildDataNotes(summary) {
  const notes = [];
  if (summary.totalWalkins === 0 && summary.totalRevenue === 0) {
    notes.push('No daily KPI entries were found for this period; revenue and footfall figures may be incomplete.');
  }
  if (summary.lostSalesSummary.totalDeals === 0) {
    notes.push('No lost sales were recorded for this period, so loss and competitor analysis is not possible.');
  }
  if (!summary.previousPeriodComparison) {
    notes.push('No previous-period data is available, so do not state any trend or growth figure.');
  }
  if (summary.totalCustomerInquiries === 0) {
    notes.push('No customer leads were recorded for this period.');
  }
  return notes;
}

/** Compact, chart-ready numbers stored with the report so the viewer can draw real data. */
function buildReportSnapshot(summary) {
  const lost = summary.lostSalesSummary || {};
  const toList = (obj, limit = 8) =>
    Object.entries(obj || {})
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);
  return {
    target: {
      targetRevenue: summary.targetRevenue,
      achievementPct: summary.targetAchievementPct,
    },
    funnel: {
      walkins: summary.totalWalkins,
      quotes: summary.totalQuotes,
      orders: summary.totalOrders,
      visitToQuote: summary.visitToQuoteRate,
      quoteToOrder: summary.quoteToOrderRate,
      overall: summary.overallConversionRate,
    },
    ops: {
      avgOrderValue: summary.avgOrderValue,
      followups: summary.totalFollowups,
      engineerCalls: summary.totalEngineerCalls,
      repeatCustomers: summary.repeatCustomersCount,
      inquiries: summary.totalCustomerInquiries,
    },
    pipeline: {
      openCount: summary.openPipelineCount,
      openValue: summary.openPipelineValue,
      overdueFollowups: summary.overdueFollowupsCount,
    },
    previous: summary.previousPeriodComparison,
    customerTypes: toList(summary.customerTypeBreakdown),
    stages: toList(summary.customerStatusBreakdown),
    demand: toList(summary.customerRequirements),
    lost: {
      avgPriceGap: lost.avgOverallPriceGap || 0,
      tiers: lost.dealTiers || null,
      reasons: (lost.reasonsBreakdown || []).slice(0, 6),
      competitors: (lost.competitorBreakdown || []).slice(0, 6),
      products: (lost.productBreakdown || []).slice(0, 6),
      byCustomerType: (lost.lostByCustomerType || []).slice(0, 6),
    },
    staff: summary.staffPerformance || [],
    signals: buildKeySignals(summary),
    dataNotes: buildDataNotes(summary),
  };
}

/**
 * Generate Comprehensive AI Business Report for the Showroom
 */
async function generateComprehensiveAiReport({
  kpis = [],
  customers = [],
  lostSales = [],
  target = null,
  prevPeriod = null,
  prevKpis = [],
  prevLostSales = [],
  reportType = 'monthly',
  period,
}) {
  const provider = await getAiProvider();
  let apiKey, model, isUsingOpenAi = false;

  if (provider === 'openai') {
    apiKey = await getOpenAiApiKey();
    model = await getOpenAiModel();
    isUsingOpenAi = true;
  } else {
    apiKey = await getGeminiApiKey();
    model = await getGeminiModel();
    if (!apiKey) {
      const openAiKey = await getOpenAiApiKey();
      if (openAiKey) {
        apiKey = openAiKey;
        model = await getOpenAiModel();
        isUsingOpenAi = true;
      }
    }
  }

  if (!apiKey) {
    const err = new Error(
      'AI API Key is missing. Please configure your OpenAI (ChatGPT) or Google Gemini API Key in Settings > AI Configuration.'
    );
    err.code = 'NO_API_KEY';
    err.statusCode = 400;
    throw err;
  }

  // Aggregate all showroom operational data into a compact token-efficient summary
  const summary = aggregateShowroomBusinessData({
    kpis,
    customers,
    lostSales,
    target,
    prevPeriod,
    prevKpis,
    prevLostSales,
    reportType,
    period,
  });

  const periodLabel =
    reportType === 'monthly'
      ? `Monthly Showroom Business Report (${period})`
      : `Annual Showroom Business Report (${period})`;

  const systemPrompt = `You are a Senior Showroom Growth Director and Retail Operations Advisor for "Vasantham Tiles & Sanitary Wares" (a premier multi-brand showroom selling Vitrified/Ceramic Tiles, Large Slabs, Sanitary Wares, CP Fittings, Bath Vanities, Tile Adhesives/Epoxy, and Kitchen Sinks).
Your mission is to analyze the showroom's operational data (revenue vs target, walk-ins, quotations, orders, customer leads and pipeline, lost sales, staff) and write a short, decision-ready business report for the owner.

HOW TO THINK:
- Start from the "KEY SIGNALS" in the dataset: they are verified facts. Explain WHY they happened and WHAT to do, in that order of importance.
- Rank by money. Put the biggest rupee leak or opportunity first; skip anything immaterial.
- Every problem and every strength must cite at least one real number from the dataset (a count, rupee value, percentage or name).
- If a data note says something is missing, say so plainly instead of guessing or padding with generic advice.

CRITICAL TONE & FORMAT RULES:
1. CLEAR & SIMPLE WORDS: plain English that owners, floor managers and sales staff understand. No essays, no corporate jargon. One idea per sentence.
2. BE SPECIFIC: tie every action to a named product category, loss reason, competitor, customer type or staff member from the data. Generic advice that would fit any showroom is not acceptable.
3. HIGH COMMERCIAL IMPACT:
   - Never recommend blindly cutting prices. In tiles and sanitary ware, price matching destroys margins.
   - Teach staff to bundle essential accessories (Tile + Polymer Adhesive + Epoxy Grout + Leveling Spacers) so rival bare-tile quotes look incomplete.
   - Emphasize speed-to-quote (under 90-minute digital WhatsApp quote dispatch with itemized wastage).
   - Address Mason / Plumber trade dynamics with ethical loyalty and technical laying guarantees.
4. STRICT PRIVACY: Never mention individual customer names or phone numbers.
5. STRICT DATA GROUNDING: Only cite numbers, percentages, competitor names, and product categories that appear in the dataset. Never invent metrics. Impact estimates must be stated as estimates and derived from dataset figures (e.g. "recovering 1 in 4 of the ₹X lost deals").
6. Staff are named only where the dataset names them, and criticism is about process, never personal.
7. STRICT JSON OUTPUT: Return strictly valid, parseable JSON matching the schema below. Write real content for every field; never copy the placeholder text in the schema.`;

  const prevCompareText = summary.previousPeriodComparison
    ? `\n- Previous Period (${summary.previousPeriodComparison.prevPeriod}) Comparison: Revenue ₹${summary.previousPeriodComparison.prevRevenue.toLocaleString('en-IN')} (${summary.previousPeriodComparison.revenueDeltaPct}), Walk-ins ${summary.previousPeriodComparison.prevWalkins}, Conv ${summary.previousPeriodComparison.prevConversionRate}, Lost Value ₹${summary.previousPeriodComparison.prevLostValue.toLocaleString('en-IN')}`
    : '';

  const keySignals = buildKeySignals(summary);
  const dataNotes = buildDataNotes(summary);
  const signalsText = keySignals.length ? keySignals.map((x) => `- ${x}`).join('\n') : '- (not enough data for signals)';
  const notesText = dataNotes.length ? dataNotes.map((x) => `- ${x}`).join('\n') : '- Data looks complete for this period.';

  const userPrompt = `Generate the ${periodLabel} using this compact showroom operational dataset:

=== KEY SIGNALS (verified facts computed from the data below) ===
${signalsText}

=== DATA NOTES ===
${notesText}

=== 1. FINANCIAL & FOOTFALL KPI SNAPSHOT ===
- Total Revenue: ₹${summary.totalRevenue.toLocaleString('en-IN')}
- Sales Target: ₹${summary.targetRevenue.toLocaleString('en-IN')} (Achievement: ${summary.targetAchievementPct}%)
- Total Orders Closed: ${summary.totalOrders} (Avg Order Value: ₹${summary.avgOrderValue.toLocaleString('en-IN')})
- Walk-in Visits: ${summary.totalWalkins}
- Quotations Given: ${summary.totalQuotes} (Visit-to-Quote: ${summary.visitToQuoteRate}, Quote-to-Order: ${summary.quoteToOrderRate})
- Overall Walk-in Conversion: ${summary.overallConversionRate}
- Customer Follow-ups Logged: ${summary.totalFollowups}
- Repeat Customers Welcomed: ${summary.repeatCustomersCount}
- Engineer / Contractor Calls Logged: ${summary.totalEngineerCalls}${prevCompareText}

=== 2. CUSTOMER LEADS, PIPELINE & DEMAND (${summary.totalCustomerInquiries} Total) ===
- Customer Types: ${JSON.stringify(summary.customerTypeBreakdown)}
- Pipeline Status: ${JSON.stringify(summary.customerStatusBreakdown)}
- Open Pipeline: ${summary.openPipelineCount} active deals (Est. Value: ₹${summary.openPipelineValue.toLocaleString('en-IN')})
- Overdue Follow-ups: ${summary.overdueFollowupsCount} open leads past nextFollowUp date
- Product Demand Mix: ${JSON.stringify(summary.customerRequirements)}

=== 3. COMPETITIVE LEAKAGE & LOST DEALS ===
- Total Lost Deals: ${summary.lostSalesSummary.totalDeals}
- Total Lost Revenue Exposure: ₹${summary.lostSalesSummary.totalLostValue.toLocaleString('en-IN')}
- Top Drop Reason: ${summary.lostSalesSummary.topLostReason}
- Chief Competitor: ${summary.lostSalesSummary.topCompetitor}
- Average Price Gap on Lost Deals: ₹${summary.lostSalesSummary.avgOverallPriceGap.toLocaleString('en-IN')}
- Lost Deal Tiers: High (>₹1L): ${summary.lostSalesSummary.dealTiers.highValue.count} (₹${summary.lostSalesSummary.dealTiers.highValue.totalValue.toLocaleString('en-IN')}), Mid (₹35k-1L): ${summary.lostSalesSummary.dealTiers.midValue.count} (₹${summary.lostSalesSummary.dealTiers.midValue.totalValue.toLocaleString('en-IN')}), Retail (<₹35k): ${summary.lostSalesSummary.dealTiers.retailValue.count} (₹${summary.lostSalesSummary.dealTiers.retailValue.totalValue.toLocaleString('en-IN')})
- Lost by Customer Type: ${JSON.stringify(summary.lostSalesSummary.lostByCustomerType)}
- Root Causes Breakdown: ${JSON.stringify(summary.lostSalesSummary.reasonsBreakdown.slice(0, 5))}
- Competitors Breakdown: ${JSON.stringify(summary.lostSalesSummary.competitorBreakdown.slice(0, 5))}
- Product Categories Lost: ${JSON.stringify(summary.lostSalesSummary.productBreakdown.slice(0, 5))}
- Anonymized Floor Notes (Sample): ${JSON.stringify(summary.lostSalesSummary.qualitativeFeedback.slice(0, 12))}

=== 4. STAFF PERFORMANCE SNAPSHOT ===
${JSON.stringify(summary.staffPerformance, null, 2)}

=== REQUIRED JSON OUTPUT SCHEMA ===
Return ONE JSON object with exactly these keys. Sizes in brackets are limits, not targets: fewer, sharper items beat padding.
{
  "title": "${periodLabel}",
  "summary": "Two sentences, max 45 words: how the period went against target and the single biggest opportunity, with numbers.",
  "showroomOverview": "Three short sentences separated by newlines: (1) revenue vs target and vs previous period if available; (2) walk-in to quote to order funnel and where it leaks; (3) rupee value of lost deals and open pipeline.",
  "strengths": ["[2-4 items] A real win with its number, e.g. 'Quotation rate hit 72% of walk-ins'."],
  "areasToImprove": [
    {
      "title": "[3-4 items, ordered by rupee impact] Short action title",
      "category": "One of: Quotation Speed, Follow-up Discipline, Product Bundling, Pricing & Value, Trade Partners, Lead Handling, Staff Coaching",
      "problem": "What is costing money, with the dataset number that proves it.",
      "solution": "Concrete steps staff can do this week; name the product, reason, competitor or customer type involved.",
      "impact": "Estimated gain derived from dataset figures, marked as an estimate.",
      "color": "Use #10B981 revenue/wins, #6366F1 leads/quotes, #EF4444 competitor/loss issues, #F59E0B conversion/targets"
    }
  ],
  "staffPerformance": "Max 3 sentences: who converts well, where quotation discipline or follow-up slips, and one coaching action. Use only names in the dataset.",
  "actionRoadmap": ["[4 items] 'Week N: one concrete owner-level action with a measurable check'."],
  "rootCauses": [
    {
      "reason": "[max 4] A loss reason that exists in the dataset, exactly as named",
      "percentage": "Share of lost deals as a number, taken from the dataset",
      "lostValue": "Rupee value from the dataset",
      "analysis": "One or two sentences on why customers dropped for this reason.",
      "commercialRemedy": "A sales-floor action or script that addresses it without cutting price."
    }
  ],
  "competitorAnalysis": [
    {
      "competitor": "[max 3] A competitor that exists in the dataset, exactly as named",
      "observedStrength": "Why customers chose them, based on the loss reasons and price gap in the data.",
      "vulnerability": "Where they are weak for tile and sanitary buyers.",
      "counterStrategy": "How to win without matching price.",
      "floorScript": "One sentence staff can say when the customer quotes this competitor."
    }
  ],
  "serviceImprovements": [
    {
      "area": "[max 3] Process area",
      "impact": "High, Medium or Low",
      "recommendation": "The standard to follow.",
      "implementationSteps": "Two or three short steps."
    }
  ],
  "proposalInclusions": ["[3-5 items] Items every quotation should state to look complete next to rival bare-tile quotes."],
  "rawMarkdown": "A clean Markdown version of the same report (headings, short bullets, one table for the KPI scorecard). No new facts beyond the fields above."
}`;

  let rawText;

  if (isUsingOpenAi) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 75000);
    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: model || 'gpt-4o-mini',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.3,
          response_format: { type: 'json_object' },
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorBody = await response.json().catch(() => ({}));
        const errorMsg =
          errorBody?.error?.message ||
          `OpenAI API Error (HTTP ${response.status}): ${response.statusText}`;
        throw new Error(errorMsg);
      }

      const data = await response.json();
      rawText = data?.choices?.[0]?.message?.content;
    } catch (netErr) {
      clearTimeout(timeoutId);
      if (netErr.name === 'AbortError') {
        throw new Error('OpenAI report generation timed out. Please try again.');
      }
      throw new Error(`Error calling OpenAI API: ${netErr.message}`);
    } finally {
      clearTimeout(timeoutId);
    }
  } else {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;

    const payload = {
      contents: [
        {
          parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }],
        },
      ],
      generationConfig: {
        temperature: 0.3,
        topP: 0.9,
        maxOutputTokens: 8192,
        responseMimeType: 'application/json',
      },
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 65000);

    let response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } catch (netErr) {
      clearTimeout(timeoutId);
      if (netErr.name === 'AbortError') {
        throw new Error('AI report generation timed out. Please try again.');
      }
      throw new Error(`Network error calling Gemini API: ${netErr.message}`);
    } finally {
      clearTimeout(timeoutId);
    }

    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      const errorMsg =
        errorBody?.error?.message ||
        `Gemini API Error (HTTP ${response.status}): ${response.statusText}`;
      throw new Error(errorMsg);
    }

    const data = await response.json();
    rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  }

  if (!rawText) {
    throw new Error('Received an empty response from AI engine. Please try again.');
  }

  // Parse JSON output
  let parsedContent;
  try {
    let cleanJson = rawText.trim();
    if (cleanJson.startsWith('```')) {
      cleanJson = cleanJson.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '');
    }
    parsedContent = JSON.parse(cleanJson);
  } catch (parseErr) {
    console.warn('Could not parse pure JSON from AI, wrapping in structured fallback:', parseErr.message);
    parsedContent = {
      title: `${periodLabel} - Business Overview & Improvement Plan`,
      summary: `Showroom Performance Audit for ${period}. Total Revenue: ₹${summary.totalRevenue.toLocaleString('en-IN')}, Walk-in Conversion: ${summary.overallConversionRate}.`,
      showroomOverview: `Achieved ₹${summary.totalRevenue.toLocaleString('en-IN')} in sales across ${summary.totalOrders} closed orders with ${summary.totalWalkins} walk-ins.`,
      strengths: [
        `Maintained steady customer footfall with ${summary.totalWalkins} walk-in visits.`,
        `Welcomed ${summary.repeatCustomersCount} loyal repeat customers during this period.`,
      ],
      areasToImprove: [
        {
          title: 'Speed Up Quotation Response',
          category: 'Quotation Turnaround',
          problem: 'Customers leave without a printed or WhatsApp quote and visit competitors.',
          solution: 'Send itemized WhatsApp PDF quotation within 90 minutes of showroom visit.',
          impact: '+15% to 20% quote conversion rate',
          color: '#6366F1',
        },
        {
          title: 'Bundle Tile Adhesive & Epoxy Grout',
          category: 'Product Bundling',
          problem: 'Competitors quote bare tile prices, making our full solution look expensive.',
          solution: 'Highlight that rival quotes miss mandatory adhesives, spacers, and waterproof epoxy.',
          impact: '+₹1,00,000 to ₹2,50,000 added revenue',
          color: '#10B981',
        },
        {
          title: 'Mason & Contractor Outreach',
          category: 'Trade Influencer',
          problem: 'Masons steer homeowners to rival dealers who offer secret kickbacks.',
          solution: 'Establish a transparent Mason Loyalty Program with certified laying support.',
          impact: 'Reclaims 3 to 5 lost project deals monthly',
          color: '#F59E0B',
        },
      ],
      staffPerformance: 'Encourage sales team to follow up on every quote within 24 hours.',
      actionRoadmap: [
        'Week 1: Enforce 90-minute digital WhatsApp quote SLA.',
        'Week 2: Train staff to bundle adhesive & epoxy with every tile quote.',
        'Week 3: Visit 10 local civil contractors and tile masons.',
        'Week 4: Review conversion rates in weekly management meeting.',
      ],
      rawMarkdown: rawText,
    };
  }

  // Cross-normalize all fields
  const rootCauses = (parsedContent.rootCauses || parsedContent.lossDrivers || []).map((rc) => ({
    reason: rc.reason || 'Pricing',
    percentage: rc.percentage || 0,
    lostValue: rc.lostValue || '',
    analysis: rc.analysis || '',
    commercialRemedy: rc.commercialRemedy || '',
    impact: rc.impact || 'High',
  }));

  const competitorAnalysis = (parsedContent.competitorAnalysis || []).map((c) => ({
    competitor: c.competitor || 'Competitor',
    observedStrength: c.observedStrength || c.competitorStrengths || 'Lower prices',
    vulnerability: c.vulnerability || 'Product quality or batch inconsistency',
    counterStrategy: c.counterStrategy || 'Value bundling and transit guarantee',
    floorScript: c.floorScript || 'Our quotes include genuine grade-A lots and transit protection.',
    marketThreat: 'High',
  }));

  const areasToImprove = (parsedContent.areasToImprove || []).map((item) => ({
    title: item.title || 'Actionable Improvement',
    category: item.category || 'Operations',
    problem: item.problem || '',
    solution: item.solution || '',
    impact: item.impact || 'High Impact',
    color: item.color || '#6366F1',
  }));

  const serviceImprovements = (parsedContent.serviceImprovements || []).map((si) => ({
    area: si.area || 'Sales Floor Standard',
    recommendation: si.recommendation || '',
    impact: si.impact || 'High',
    implementationSteps: si.implementationSteps || '',
  }));

  const proposalInclusions = parsedContent.proposalInclusions || parsedContent.whatToInclude || [
    'Itemized tile coverage with 8-10% standard wastage calculation',
    'Certified polymer adhesive and waterproof epoxy grout recommendation',
    'Zero-breakage transit replacement guarantee',
  ];

  const actionRoadmap = parsedContent.actionRoadmap || [
    'Enforce 90-minute WhatsApp quotation turnaround standard.',
    'Bundle adhesives and grouts on all tile quotations.',
    'Conduct contractor and mason loyalty engagement visits.',
  ];

  return {
    title: parsedContent.title || `${periodLabel} - Business Report`,
    summary: parsedContent.summary || `Showroom performance and strategic improvement report for ${period}`,
    snapshot: buildReportSnapshot(summary),
    metrics: {
      totalRevenue: summary.totalRevenue,
      totalOrders: summary.totalOrders,
      totalQuotes: summary.totalQuotes,
      totalWalkins: summary.totalWalkins,
      conversionRate: summary.overallConversionRate,
      totalFollowups: summary.totalFollowups,
      repeatCustomersCount: summary.repeatCustomersCount,
      totalCustomerInquiries: summary.totalCustomerInquiries,
      totalLostDeals: summary.lostSalesSummary.totalDeals,
      totalLostValue: summary.lostSalesSummary.totalLostValue,
      avgDealSize: summary.lostSalesSummary.avgDealSize,
      topLostReason: summary.lostSalesSummary.topLostReason,
      topCompetitor: summary.lostSalesSummary.topCompetitor,
      analyzedAt: new Date(),
    },
    content: {
      showroomOverview: parsedContent.showroomOverview || parsedContent.summary || '',
      strengths: parsedContent.strengths || [],
      areasToImprove,
      staffPerformance: parsedContent.staffPerformance || '',
      actionRoadmap,
      executiveSummary: parsedContent.executiveSummary || parsedContent.summary || '',
      rootCauses,
      lossDrivers: rootCauses,
      competitorAnalysis,
      serviceImprovements,
      serviceGaps: serviceImprovements.map((s) => s.area),
      waysToImprove: areasToImprove.map((a) => a.solution),
      proposalInclusions,
      whatToInclude: proposalInclusions,
      rawMarkdown: parsedContent.rawMarkdown || rawText,
    },
    generatedBy: isUsingOpenAi ? `OpenAI ChatGPT (${model})` : `Gemini AI (${model})`,
  };
}

/**
 * Build a minimalistic, executive-grade prompt formatted for pasting into chatgpt.com
 * Feeds compact showroom data (Revenue, Walkins, Inquiries, Lost Sales) and requests a modern PDF report
 */
function buildChatGPTWebPrompt({
  kpis = [],
  customers = [],
  lostSales = [],
  target = null,
  prevPeriod = null,
  prevKpis = [],
  prevLostSales = [],
  reportType = 'monthly',
  period,
}) {
  const summary = aggregateShowroomBusinessData({
    kpis,
    customers,
    lostSales,
    target,
    prevPeriod,
    prevKpis,
    prevLostSales,
    reportType,
    period,
  });

  const periodLabel =
    reportType === 'monthly'
      ? `Monthly Showroom Business & Insights Report (${period})`
      : `Annual Showroom Business & Insights Report (${period})`;

  const reasonsTable = summary.lostSalesSummary.reasonsBreakdown
    .map((r) => `| ${r.reason} | ${r.count} | ₹${r.totalLostValue.toLocaleString('en-IN')} | ${r.percentage}% |`)
    .join('\n');

  const competitorTable = summary.lostSalesSummary.competitorBreakdown
    .map((c) => `| ${c.competitor} | ${c.count} | ₹${c.totalValue.toLocaleString('en-IN')} | ₹${c.avgPriceDifference.toLocaleString('en-IN')} |`)
    .join('\n');

  const productTable = summary.lostSalesSummary.productBreakdown
    .map((p) => `| ${p.product} | ${p.dealsAffected} | ₹${p.totalLostValue.toLocaleString('en-IN')} | ${p.shareOfLostRevenue} |`)
    .join('\n');

  const staffTable = summary.staffPerformance
    .map((s) => `| ${s.staffName} | ${s.walkinVisits} | ${s.quotesGiven} | ${s.ordersClosed} | ₹${s.revenueGenerated.toLocaleString('en-IN')} | ${s.conversionRate} | ${s.lostDeals} |`)
    .join('\n');

  const keySignals = buildKeySignals(summary);
  const dataNotes = buildDataNotes(summary);

  return `# PROMPT: MINIMALISTIC SHOWROOM BUSINESS REPORT & PDF GENERATION

**Role:** You are a senior retail operations advisor for "Vasantham Tiles & Sanitary Wares", a multi-brand showroom selling vitrified/ceramic tiles, large slabs, sanitary ware, CP fittings, vanities, adhesives/epoxy and sinks.

**Task:** Write the **${periodLabel}** for the showroom owner from the data below, as a clean, print-ready document (use tables, short bullets and clear headings so it can be saved as a PDF).

**How to write it:**
1. Start from the *Key Signals* below. They are verified facts. Explain *why* they happened and *what to do*, biggest rupee impact first.
2. Use simple, plain English. No essays, no jargon. Each finding must quote a real number or name from the data.
3. Use only the data given. Never invent figures, competitors, products or trends. If a Data Note says something is missing, say so instead of guessing.
4. Do not recommend blind price cuts. Win on a complete quotation (tile + adhesive + epoxy grout + spacers + wastage), fast itemised WhatsApp quotes, zero-breakage transit cover and trade (mason/plumber) relationships.
5. Never mention individual customers' names or phone numbers.
6. Colour guide: green for revenue/wins, indigo for walk-ins/quotes/leads, red for losses/competitors, amber for conversion/targets.

---

### KEY SIGNALS (verified):
${keySignals.length ? keySignals.map((x) => '- ' + x).join('\n') : '- Not enough data for signals.'}

### DATA NOTES:
${dataNotes.length ? dataNotes.map((x) => '- ' + x).join('\n') : '- Data looks complete for this period.'}

---

### COMPACT SHOWROOM OPERATIONAL DATASET (${period.toUpperCase()}):

#### 1. 📊 Executive Financial & Footfall Snapshot:
- **Total Revenue:** ₹${summary.totalRevenue.toLocaleString('en-IN')} / Target: ₹${summary.targetRevenue.toLocaleString('en-IN')} (${summary.targetAchievementPct}% achieved)
- **Closed Orders:** ${summary.totalOrders} (Average Order Value: ₹${summary.avgOrderValue.toLocaleString('en-IN')})
- **Walk-in Customer Visits:** ${summary.totalWalkins}
- **Quotations Issued:** ${summary.totalQuotes} (Visit-to-Quote: ${summary.visitToQuoteRate} | Quote-to-Order: ${summary.quoteToOrderRate})
- **Overall Walk-in Conversion:** ${summary.overallConversionRate}
- **Follow-up Calls / Visits:** ${summary.totalFollowups} | **Engineer / Contractor Calls:** ${summary.totalEngineerCalls}
- **Repeat Customers:** ${summary.repeatCustomersCount}
- **Customer Inquiries Logged:** ${summary.totalCustomerInquiries}${summary.previousPeriodComparison ? `\n- **Trend vs ${summary.previousPeriodComparison.prevPeriod}:** Revenue ₹${summary.previousPeriodComparison.prevRevenue.toLocaleString('en-IN')} (${summary.previousPeriodComparison.revenueDeltaPct}), Conv ${summary.previousPeriodComparison.prevConversionRate}, Lost Value ₹${summary.previousPeriodComparison.prevLostValue.toLocaleString('en-IN')}` : ''}

#### 2. 👥 Customer Lead Types, Pipeline & Product Demand:
- Customer Types: ${Object.entries(summary.customerTypeBreakdown).map(([k, v]) => `${k} (${v})`).join(', ') || 'Retail Homeowners'}
- Deal Stages: ${Object.entries(summary.customerStatusBreakdown).map(([k, v]) => `${k} (${v})`).join(', ') || 'Active'}
- Open Pipeline: ${summary.openPipelineCount} active leads (Est. Value: ₹${summary.openPipelineValue.toLocaleString('en-IN')}) | **Overdue Follow-ups:** ${summary.overdueFollowupsCount}
- Product Demand Mix: ${Object.entries(summary.customerRequirements).map(([k, v]) => `${k} (${v})`).join(', ') || 'Not specified'}

#### 3. 📉 Lost Sales & Competitive Leakage:
- **Total Lost Deals:** ${summary.lostSalesSummary.totalDeals}
- **Lost Revenue Exposure:** ₹${summary.lostSalesSummary.totalLostValue.toLocaleString('en-IN')}
- **Top Loss Reason:** ${summary.lostSalesSummary.topLostReason}
- **Chief Competitor:** ${summary.lostSalesSummary.topCompetitor}
- **Average Price Undercut:** ₹${summary.lostSalesSummary.avgOverallPriceGap.toLocaleString('en-IN')}
- **Deal Size Tiers:** High (>₹1L): ${summary.lostSalesSummary.dealTiers.highValue.count} (₹${summary.lostSalesSummary.dealTiers.highValue.totalValue.toLocaleString('en-IN')}) | Mid (₹35k-1L): ${summary.lostSalesSummary.dealTiers.midValue.count} (₹${summary.lostSalesSummary.dealTiers.midValue.totalValue.toLocaleString('en-IN')}) | Retail (<₹35k): ${summary.lostSalesSummary.dealTiers.retailValue.count} (₹${summary.lostSalesSummary.dealTiers.retailValue.totalValue.toLocaleString('en-IN')})
${summary.lostSalesSummary.lostByCustomerType.length > 0 ? `- **Lost by Customer Type:** ${summary.lostSalesSummary.lostByCustomerType.map((c) => `${c.customerType}: ${c.count} (₹${c.totalLostValue.toLocaleString('en-IN')}, ${c.sharePct})`).join(' | ')}\n` : ''}${summary.lostSalesSummary.qualitativeFeedback.length > 0 ? `- **Anonymized Floor Notes:** ${summary.lostSalesSummary.qualitativeFeedback.slice(0, 10).map((n) => `"${n}"`).join('; ')}\n` : ''}

${summary.lostSalesSummary.reasonsBreakdown.length > 0 ? `| Primary Drop Reason | Deals | Value Lost | % Share |\n|---|---|---|---|\n${reasonsTable}\n` : ''}
${summary.lostSalesSummary.competitorBreakdown.length > 0 ? `| Competing Dealer | Deals Won | Value Lost | Avg Price Gap |\n|---|---|---|---|\n${competitorTable}\n` : ''}
${summary.lostSalesSummary.productBreakdown.length > 0 ? `| Product Category | Deals | Value Lost | Revenue Share |\n|---|---|---|---|\n${productTable}\n` : ''}

${summary.staffPerformance.length > 0 ? `#### 4. 👨‍💼 Sales Executive Performance:\n| Staff Member | Visits | Quotes | Orders | Revenue | Conv % | Lost Deals |\n|---|---|---|---|---|---|---|\n${staffTable}\n` : ''}

---

### REQUIRED REPORT STRUCTURE (print-ready, about 2 pages):

#### 1. Executive Scorecard
- A table: Revenue vs Target (and vs previous period if given), Orders and Average Order Value, Walk-ins, Quotations, Conversion %, Lost Revenue, Open Pipeline.
- Two sentences on overall health in plain words.

#### 2. Funnel & Follow-up Health
- Walk-in to Quote to Order, showing the stage where most customers are lost and what that is worth in rupees.
- Open pipeline and overdue follow-ups: how much of the target gap the pipeline can close.

#### 3. Why Deals Were Lost
- Top 3 reasons and top competitors from the tables, with the rupee value and what each tells us about price, service or product.

#### 4. Strengths (2-3 bullets)
- Real wins with their numbers.

#### 5. Top 3-4 Improvements, ordered by rupee impact
For each: **Title**, **Problem** (with the number), **Fix** (steps staff can do this week, naming the product, reason, competitor or customer type involved), **Estimated impact** (marked as an estimate, based on the data).

#### 6. Sales Team Snapshot
- Who converts well, who needs quotation or follow-up coaching, and one coaching action. Process-focused, not personal.

#### 7. On-Floor Scripts
- Two one-line scripts for the most common objection in the data (for example a named competitor being cheaper), without cutting price.

#### 8. 4-Week Action Checklist
- Four measurable actions, one per week.

Generate the complete report now.`;
}

/**
 * Build a minimalistic, executive-grade prompt formatted for pasting into Google Gemini (gemini.google.com)
 */
function buildGeminiWebPrompt(params) {
  // Uses the exact same comprehensive dataset structure optimized for Gemini AI model input
  const basePrompt = buildChatGPTWebPrompt(params);
  return basePrompt.replace('# PROMPT: MINIMALISTIC SHOWROOM BUSINESS REPORT & PDF GENERATION', '# GEMINI AI PROMPT: SHOWROOM BUSINESS INTELLIGENCE & PDF REPORT GENERATION');
}

// Backward compatibility alias: generateLostSalesReport calls generateComprehensiveAiReport
const generateLostSalesReport = generateComprehensiveAiReport;

module.exports = {
  getAiProvider,
  getOpenAiApiKey,
  getOpenAiModel,
  testOpenAiApiKey,
  getGeminiApiKey,
  getGeminiModel,
  testApiKey,
  aggregateLostSalesData,
  aggregateShowroomBusinessData,
  generateComprehensiveAiReport,
  generateLostSalesReport,
  buildChatGPTWebPrompt,
  buildGeminiWebPrompt,
};
