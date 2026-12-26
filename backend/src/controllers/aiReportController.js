const AiReport = require('../models/AiReport');
const LostSale = require('../models/LostSale');
const DailyKPI = require('../models/DailyKPI');
const Customer = require('../models/Customer');
const SalesTarget = require('../models/SalesTarget');
const YearlyTarget = require('../models/YearlyTarget');
const aiService = require('../services/aiService');
const { sendServerError } = require('../utils/httpError');

/**
 * GET /api/ai-reports/status
 * Returns quota lock status for current month and current year
 */
exports.getReportStatus = async (req, res) => {
  try {
    const today = new Date();
    const currentMonth = req.query.month || today.toISOString().substring(0, 7); // 'YYYY-MM'
    const currentYear = req.query.year || today.getFullYear().toString(); // 'YYYY'

    const [existingMonthly, existingYearly, openAiKey, geminiKey] = await Promise.all([
      AiReport.findOne({ reportType: 'monthly', period: currentMonth }),
      AiReport.findOne({ reportType: 'yearly', period: currentYear }),
      aiService.getOpenAiApiKey(),
      aiService.getGeminiApiKey(),
    ]);

    const hasApiKey = Boolean(openAiKey || geminiKey);

    res.json({
      success: true,
      currentMonth,
      currentYear,
      hasApiKey,
      activeProvider: openAiKey ? 'openai' : (geminiKey ? 'gemini' : null),
      monthly: {
        locked: false,
        hasReport: Boolean(existingMonthly),
        reportId: existingMonthly?._id || null,
        generatedAt: existingMonthly?.createdAt || null,
        period: currentMonth,
        title: existingMonthly?.title || null,
        existingReport: existingMonthly || null,
      },
      yearly: {
        locked: false,
        hasReport: Boolean(existingYearly),
        reportId: existingYearly?._id || null,
        generatedAt: existingYearly?.createdAt || null,
        period: currentYear,
        title: existingYearly?.title || null,
        existingReport: existingYearly || null,
      },
    });
  } catch (err) {
    console.error('Error fetching AI report status:', err);
    return sendServerError(res, err, 'aiReportController', 'Failed to process AI report request.');
  }
};

/**
 * Compute the immediately preceding period string ('YYYY-MM' -> prev month, 'YYYY' -> prev year)
 */
function getPreviousPeriod(reportType, period) {
  if (reportType === 'monthly' && /^\d{4}-\d{2}$/.test(period)) {
    const [y, m] = period.split('-').map(Number);
    const prevDate = new Date(Date.UTC(y, m - 2, 1));
    return prevDate.toISOString().substring(0, 7);
  }
  if (/^\d{4}$/.test(period)) {
    return String(Number(period) - 1);
  }
  return null;
}

/**
 * Fetch all operational records for a period plus compact previous-period metrics for trend deltas
 */
async function fetchPeriodDataset(reportType, period) {
  const dateRegex = new RegExp(`^${period}`);
  const prevPeriod = getPreviousPeriod(reportType, period);
  const prevRegex = prevPeriod ? new RegExp(`^${prevPeriod}`) : null;

  const [kpiRecords, lostSaleRecords, customerDocs, salesTargetDocs, prevKpiRecords, prevLostSaleRecords] =
    await Promise.all([
      DailyKPI.find({ dateString: { $regex: dateRegex } }).lean(),
      LostSale.find({ dateString: { $regex: dateRegex }, status: { $ne: 'win_back' } }).lean(),
      Customer.find({}).select('customerId data status createdAt').lean(),
      SalesTarget.find({ month: reportType === 'monthly' ? period : { $regex: dateRegex } }).lean(),
      prevRegex ? DailyKPI.find({ dateString: { $regex: prevRegex } }).select('salesValue ordersCount walkins').lean() : Promise.resolve([]),
      prevRegex ? LostSale.find({ dateString: { $regex: prevRegex }, status: { $ne: 'win_back' } }).select('quoteValue').lean() : Promise.resolve([]),
    ]);

  // Filter customers strictly matching the selected period (by entryDate or createdAt)
  const periodCustomers = (customerDocs || []).filter((c) => {
    const d = c.data || {};
    const eDate = d.entryDate || (c.createdAt ? require('../utils/date').toDateString(c.createdAt) : '');
    return eDate.startsWith(period);
  });

  // Aggregate SalesTarget across all matching months (fixes yearly report target summing)
  let aggregatedTarget = null;
  if (salesTargetDocs && salesTargetDocs.length > 0) {
    const staffMap = {};
    let totalShowroomTarget = 0;
    salesTargetDocs.forEach((doc) => {
      totalShowroomTarget += Number(doc.showroomTarget) || 0;
      (doc.staffTargets || []).forEach((st) => {
        if (st.disabled || !st.staffName) return;
        staffMap[st.staffName] = (staffMap[st.staffName] || 0) + (Number(st.target) || 0);
      });
    });
    aggregatedTarget = {
      showroomTarget: totalShowroomTarget,
      staffTargets: Object.entries(staffMap).map(([staffName, target]) => ({ staffName, target })),
    };
  }

  // A yearly report measures against the annual target when one has been set on the dashboard
  if (reportType === 'yearly') {
    const yearly = await YearlyTarget.findOne({ year: period }).lean();
    if (yearly && Number(yearly.target) > 0) {
      aggregatedTarget = { ...(aggregatedTarget || { staffTargets: [] }), showroomTarget: Number(yearly.target) };
    }
  }

  return {
    kpiRecords: kpiRecords || [],
    lostSaleRecords: lostSaleRecords || [],
    periodCustomers,
    aggregatedTarget,
    prevPeriod,
    prevKpiRecords: prevKpiRecords || [],
    prevLostSaleRecords: prevLostSaleRecords || [],
  };
}

/**
 * POST /api/ai-reports/generate
 * Generates an AI comprehensive business report (all showroom data analyzed)
 */
exports.generateReport = async (req, res) => {
  try {
    const { reportType = 'monthly' } = req.body;
    const today = new Date();
    const currentMonth = today.toISOString().substring(0, 7);
    const currentYear = today.getFullYear().toString();

    const period =
      req.body.period || (reportType === 'monthly' ? currentMonth : currentYear);

    const {
      kpiRecords,
      lostSaleRecords,
      periodCustomers,
      aggregatedTarget,
      prevPeriod,
      prevKpiRecords,
      prevLostSaleRecords,
    } = await fetchPeriodDataset(reportType, period);

    const hasAnyRecords =
      kpiRecords.length > 0 ||
      lostSaleRecords.length > 0 ||
      periodCustomers.length > 0;

    if (!hasAnyRecords) {
      return res.status(400).json({
        success: false,
        message: `No showroom operational data (daily KPIs, customer visits, or lost deals) found for ${reportType === 'monthly' ? 'month' : 'year'} "${period}". Only data from the selected period is fed into the AI report. Please ensure showroom activities or lost sales are recorded for ${period}.`,
      });
    }

    // 2. Generate through AI Service (OpenAI ChatGPT or Gemini)
    const reportData = await aiService.generateComprehensiveAiReport({
      kpis: kpiRecords,
      customers: periodCustomers,
      lostSales: lostSaleRecords,
      target: aggregatedTarget,
      prevPeriod,
      prevKpis: prevKpiRecords,
      prevLostSales: prevLostSaleRecords,
      reportType,
      period,
    });

    // 3. Store in database (Update existing or create new)
    const savedReport = await AiReport.findOneAndUpdate(
      { reportType, period },
      {
        reportType,
        period,
        title: reportData.title,
        summary: reportData.summary,
        metrics: reportData.metrics,
        snapshot: reportData.snapshot,
        content: reportData.content,
        generatedBy: reportData.generatedBy,
        updatedAt: new Date(),
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    res.status(200).json({
      success: true,
      message: `${reportType === 'monthly' ? 'Monthly' : 'Yearly'} AI Showroom Business Report successfully generated!`,
      data: savedReport,
    });
  } catch (err) {
    console.error('Error generating AI report:', err);
    const isNoApiKey = err.code === 'NO_API_KEY' || (err.message && err.message.toLowerCase().includes('api key'));
    const statusCode = err.statusCode || (isNoApiKey ? 400 : 500);
    res.status(statusCode).json({
      success: false,
      code: isNoApiKey ? 'NO_API_KEY' : 'AI_ERROR',
      message: isNoApiKey
        ? 'AI API Key is missing. Please configure your OpenAI or Gemini API Key in Settings > AI Configuration.'
        : (err.message || 'Failed to generate AI report.'),
    });
  }
};

/**
 * GET /api/ai-reports/history
 * Returns list of previously generated reports
 */
exports.getReportsHistory = async (req, res) => {
  try {
    const reports = await AiReport.find()
      .select('reportType period title summary metrics snapshot content generatedBy createdAt')
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      success: true,
      data: reports,
    });
  } catch (err) {
    console.error('Error fetching report history:', err);
    return sendServerError(res, err, 'aiReportController', 'Failed to process AI report request.');
  }
};

/**
 * GET /api/ai-reports/:id
 * Returns single full report
 */
exports.getReportById = async (req, res) => {
  try {
    const report = await AiReport.findById(req.params.id).lean();
    if (!report) {
      return res.status(404).json({ success: false, message: 'Report not found' });
    }

    res.json({
      success: true,
      data: report,
    });
  } catch (err) {
    console.error('Error fetching report by ID:', err);
    return sendServerError(res, err, 'aiReportController', 'Failed to process AI report request.');
  }
};

/**
 * GET /api/ai-reports/chatgpt-prompt & /api/ai-reports/gemini-prompt
 * Builds complete, formatted ChatGPT/Gemini prompt with all showroom operational data
 */
exports.getChatGptPrompt = async (req, res) => {
  try {
    const today = new Date();
    const currentMonth = today.toISOString().substring(0, 7);
    const currentYear = today.getFullYear().toString();
    const reportType = req.query.reportType || 'monthly';
    const period = req.query.period || (reportType === 'monthly' ? currentMonth : currentYear);
    const provider = (req.query.provider || 'chatgpt').toLowerCase();

    const {
      kpiRecords,
      lostSaleRecords,
      periodCustomers,
      aggregatedTarget,
      prevPeriod,
      prevKpiRecords,
      prevLostSaleRecords,
    } = await fetchPeriodDataset(reportType, period);

    const hasAnyRecords =
      kpiRecords.length > 0 ||
      lostSaleRecords.length > 0 ||
      periodCustomers.length > 0;

    if (!hasAnyRecords) {
      return res.status(400).json({
        success: false,
        message: `No showroom operational data found for ${reportType === 'monthly' ? 'month' : 'year'} "${period}". Please ensure showroom activities or lost sales are recorded for this period before generating a prompt.`,
      });
    }

    const promptBuilder = provider === 'gemini' ? aiService.buildGeminiWebPrompt : aiService.buildChatGPTWebPrompt;

    const prompt = promptBuilder({
      kpis: kpiRecords,
      customers: periodCustomers,
      lostSales: lostSaleRecords,
      target: aggregatedTarget,
      prevPeriod,
      prevKpis: prevKpiRecords,
      prevLostSales: prevLostSaleRecords,
      reportType,
      period,
    });

    const payload = {
      period,
      reportType,
      provider,
      recordCount: (kpiRecords?.length || 0) + (lostSaleRecords?.length || 0) + (periodCustomers?.length || 0),
      prompt,
      targetUrl: provider === 'gemini' ? 'https://gemini.google.com/app' : 'https://chatgpt.com/',
      chatGptUrl: 'https://chatgpt.com/',
      geminiUrl: 'https://gemini.google.com/app',
    };

    res.json({
      success: true,
      ...payload,
      data: payload,
    });
  } catch (err) {
    console.error('Error generating AI prompt:', err);
    return sendServerError(res, err, 'aiReportController', 'Failed to process AI report request.');
  }
};

exports.getGeminiPrompt = async (req, res) => {
  req.query.provider = 'gemini';
  return exports.getChatGptPrompt(req, res);
};

