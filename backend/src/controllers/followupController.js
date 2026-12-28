const Customer = require('../models/Customer');
const mongoose = require('mongoose');
const { toDateString } = require('../utils/date');
const { isSameStaff } = require('../utils/staff');
const { syncCustomerLostSaleStatus } = require('./customerController');
const { canonicalStage, validOrderAmount, resolveStage, isLostStatus: isLostStatusValue, isConfirmedStatus: isConfirmedStatusValue } = require('../utils/status');
const { syncCustomerCommission, cancelCustomerCommission } = require('../utils/commissionSync');
const { sendServerError } = require('../utils/httpError');

/**
 * Helper to safely extract Customer fields whether Map or Object
 */
const extractCustomerData = (customerDoc) => {
  const c = customerDoc.toObject ? customerDoc.toObject() : customerDoc;
  const d = c.data instanceof Map ? Object.fromEntries(c.data) : (c.data || {});
  
  // Calculate lead temperature if not explicitly set
  let temp = d.leadTemperature || d.temperature;
  const qVal = Number(d.quotationValue) || Number(d.orderValue) || Number(d.tileBudget) || 0;
  
  if (!temp) {
    if (d.status === 'Negotiation' || qVal >= 100000) {
      temp = 'Hot';
    } else if (d.status === 'Quotation' || d.status === 'Follow-up') {
      temp = 'Warm';
    } else {
      temp = 'Future';
    }
  }

  return {
    _id: c._id,
    customerId: c.customerId,
    customerName: d.customerName || 'Unnamed Customer',
    phone: d.phone || '',
    customerType: d.customerType || 'Building Owner',
    status: d.status || 'New Lead',
    salesperson: d.salesperson || (c.createdBy?.name || 'Showroom Staff'),
    requirement: d.requirement || 'Tiles & Sanitary',
    approxQuantity: d.approxQuantity || '',
    quotationValue: qVal,
    nextFollowUp: d.nextFollowUp || '',
    lastFollowUp: d.lastFollowUp || '',
    followUpCount: Number(d.followUpCount) || 0,
    lastReason: d.lastReason || '',
    leadTemperature: temp, // 'Hot', 'Warm', 'Future'
    notes: d.notes || '',
    discussionNotes: d.discussionNotes || '',
    conversationRemarks: d.conversationRemarks || d.remarks || '',
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
};

/**
 * Get Follow-ups List segmented by Time-Horizons (Today, Upcoming 7 Days, Overdue, All)
 */
exports.getFollowupsList = async (req, res) => {
  try {
    const {
      tab = 'today', // 'today', 'upcoming', 'overdue', 'all'
      temperature, // 'Hot', 'Warm', 'Future', 'all'
      salesperson,
      search,
    } = req.query;

    const todayStr = toDateString(new Date());

    // Calculate 7 days ahead
    const next7DaysDate = new Date();
    next7DaysDate.setDate(next7DaysDate.getDate() + 7);
    const next7DaysStr = toDateString(next7DaysDate);

    // Fetch all active, non-archived, non-closed, non-lost customers
    const rawCustomers = await Customer.find({
      status: { $nin: ['archived'] },
    }).select('-notes -updatedBy').sort({ updatedAt: -1 }).lean();

    const allFollowups = [];

    rawCustomers.forEach((doc) => {
      const c = extractCustomerData(doc);

      // Skip closed/won or lost/cancelled deals from active follow-up queue
      const statusLower = (c.status || '').toLowerCase();
      const isConfirmedOrWon = isConfirmedStatusValue(c.status);
      const isLost = isLostStatusValue(c.status);

      if (isConfirmedOrWon || isLost || statusLower === 'archived') return;

      // Determine Time-Horizon Bucket
      let bucket = 'upcoming';
      let daysDiff = 0;
      const validFollowupDate = /^\d{4}-\d{2}-\d{2}$/.test(String(c.nextFollowUp || ''));

      if (!c.nextFollowUp || !validFollowupDate) {
        // If no valid YYYY-MM-DD date is set, default to today's active calling queue
        bucket = 'today';
      } else if (c.nextFollowUp < todayStr) {
        bucket = 'overdue';
        const diffTime = Math.abs(new Date(todayStr) - new Date(c.nextFollowUp));
        daysDiff = Number.isFinite(diffTime) ? Math.ceil(diffTime / (1000 * 60 * 60 * 24)) : 0;
      } else if (c.nextFollowUp === todayStr) {
        bucket = 'today';
        daysDiff = 0;
      } else if (c.nextFollowUp > todayStr && c.nextFollowUp <= next7DaysStr) {
        bucket = 'upcoming';
        const diffTime = Math.abs(new Date(c.nextFollowUp) - new Date(todayStr));
        daysDiff = Number.isFinite(diffTime) ? Math.ceil(diffTime / (1000 * 60 * 60 * 24)) : 0;
      } else {
        bucket = 'future';
        const diffTime = Math.abs(new Date(c.nextFollowUp) - new Date(todayStr));
        daysDiff = Number.isFinite(diffTime) ? Math.ceil(diffTime / (1000 * 60 * 60 * 24)) : 0;
      }

      allFollowups.push({
        ...c,
        bucket,
        daysDiff,
      });
    });

    // Apply Salesperson / Employee Role Scoping
    let scopedFollowups = allFollowups;
    if (req.user && req.user.role === 'employee') {
      scopedFollowups = allFollowups.filter((f) => isSameStaff(f.salesperson, req.user.name));
    } else if (salesperson && salesperson !== 'all') {
      scopedFollowups = allFollowups.filter((f) => isSameStaff(f.salesperson, salesperson));
    }

    // Calculate Scoped Counts
    let todayCount = 0;
    let upcomingCount = 0;
    let overdueCount = 0;
    let hotCount = 0;
    let totalPipelineValue = 0;

    scopedFollowups.forEach((f) => {
      const qVal = f.quotationValue || 0;
      totalPipelineValue += qVal;
      if (f.leadTemperature === 'Hot') hotCount += 1;
      if (f.bucket === 'today') todayCount += 1;
      if (f.bucket === 'upcoming' || f.bucket === 'future') upcomingCount += 1;
      if (f.bucket === 'overdue') overdueCount += 1;
    });

    // Apply Filter by Tab
    let filtered = scopedFollowups;
    if (tab === 'today') {
      filtered = filtered.filter((f) => f.bucket === 'today');
    } else if (tab === 'overdue') {
      filtered = filtered.filter((f) => f.bucket === 'overdue');
    } else if (tab === 'upcoming') {
      filtered = filtered.filter((f) => f.bucket === 'upcoming' || f.bucket === 'future');
    }

    // Apply Temperature Filter (if specified)
    if (temperature && temperature !== 'all') {
      filtered = filtered.filter((f) => f.leadTemperature === temperature);
    }

    // Apply Search Query
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      filtered = filtered.filter((f) => {
        const name = String(f.customerName || '').toLowerCase();
        const phone = String(f.phone || '');
        const id = String(f.customerId || '').toLowerCase();
        const reqStr = Array.isArray(f.requirement) ? f.requirement.join(' ').toLowerCase() : String(f.requirement || '').toLowerCase();
        const reason = String(f.lastReason || '').toLowerCase();
        return (
          name.includes(q) ||
          phone.includes(q) ||
          id.includes(q) ||
          reqStr.includes(q) ||
          reason.includes(q)
        );
      });
    }

    // Sort: Overdue sorted by most overdue first; Today sorted by quotation value; Upcoming sorted by nearest date
    if (tab === 'overdue') {
      filtered.sort((a, b) => b.daysDiff - a.daysDiff);
    } else if (tab === 'today') {
      filtered.sort((a, b) => (b.leadTemperature === 'Hot' ? 1 : 0) - (a.leadTemperature === 'Hot' ? 1 : 0) || b.quotationValue - a.quotationValue);
    } else {
      filtered.sort((a, b) => (a.nextFollowUp || '9999').localeCompare(b.nextFollowUp || '9999'));
    }

    res.status(200).json({
      success: true,
      data: filtered,
      counts: {
        today: todayCount,
        upcoming: upcomingCount,
        overdue: overdueCount,
        hot: hotCount,
        total: scopedFollowups.length,
        totalPipelineValue,
      },
    });
  } catch (error) {
    return sendServerError(res, error, 'getFollowupsList', 'Failed to fetch follow-ups list.');
  }
};

/**
 * Log Follow-up Activity & Reschedule
 */
exports.logFollowupActivity = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      outcome,
      discussionNotes,
      nextFollowUp,
      leadTemperature,
      statusUpdate,
      quotationValue,
      houseStage,
      requirement,
    } = req.body;

    for (const [label, value] of [['Outcome', outcome], ['Notes', discussionNotes], ['Status', statusUpdate], ['Lead temperature', leadTemperature], ['House stage', houseStage]]) {
      if (value !== undefined && value !== null && typeof value !== 'string') {
        return res.status(400).json({ success: false, message: `${label} must be text.` });
      }
    }
    if (nextFollowUp !== undefined && nextFollowUp !== null && nextFollowUp !== '' && !require('../utils/input').isValidDay(nextFollowUp)) {
      return res.status(400).json({ success: false, message: 'The next follow-up date is not valid.' });
    }
    for (const [label, value] of [['Quotation value', quotationValue], ['Order value', req.body.orderValue]]) {
      if (value !== undefined && value !== null && value !== '' && !require('../utils/input').isAmount(value)) {
        return res.status(400).json({ success: false, message: `${label} must be a number from 0 upwards.` });
      }
    }

    const customer = mongoose.isValidObjectId(id)
      ? await Customer.findById(id)
      : await Customer.findOne({ customerId: id });
    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer record not found' });
    }

    const currentData = customer.data instanceof Map ? Object.fromEntries(customer.data) : (customer.data || {});
    if (req.user && req.user.role === 'employee') {
      const createdById = customer.createdBy?.userId?._id || customer.createdBy?.userId;
      const canAccess =
        (createdById && String(createdById) === String(req.user._id)) ||
        isSameStaff(currentData.salesperson, req.user.name);
      if (!canAccess) {
        return res.status(403).json({
          success: false,
          message: 'Access Denied: You can only log follow-ups for customers assigned to you.',
        });
      }
    }

    const todayStr = toDateString(new Date());
    const previous = canonicalStage(currentData.status, customer.status);
    const wasLost = isLostStatusValue(previous);
    const action = {
      'Order Confirmed / Ready for Billing': 'Order Confirmed',
      'Order Confirmed': 'Order Confirmed',
      'Deal Lost / Postponed': 'Lost',
      Lost: 'Lost',
    };
    const outcomeStage = Object.hasOwn(action, outcome) ? action[outcome] : null;
    let requested = resolveStage(statusUpdate);
    if (statusUpdate !== undefined && !requested) {
      const form = await require('../models/CustomerForm').findOne({ status: 'published' }).sort({ version: -1 }).lean();
      requested = resolveStage(statusUpdate, form?.fields);
      if (!requested) return res.status(400).json({ success: false, message: 'Unknown pipeline stage.' });
    }
    if (requested && outcomeStage && requested !== outcomeStage) {
      return res.status(400).json({ success: false, message: 'Outcome and pipeline stage disagree.' });
    }
    const stage = requested || outcomeStage || previous;
    const isLostStatus = isLostStatusValue(stage);
    if (isConfirmedStatusValue(stage) && (requested || outcomeStage || req.body.orderValue !== undefined)
        && !validOrderAmount(req.body.orderValue)) {
      return res.status(400).json({ success: false, message: 'Enter a positive confirmed order amount.' });
    }
    customer.$locals.actor = req.user.name;
    currentData.status = stage;
    customer.status = stage;
    // Update last follow-up history automatically to the date of follow-up
    currentData.lastFollowUp = todayStr;
    currentData.followUpCount = (Number(currentData.followUpCount) || 0) + 1;
    if (nextFollowUp) {
      currentData.nextFollowUp = toDateString(nextFollowUp);
    }
    if (leadTemperature) {
      currentData.leadTemperature = leadTemperature;
      currentData.temperature = leadTemperature;
    }
    if (quotationValue !== undefined && Number(quotationValue) >= 0) {
      currentData.quotationValue = Number(quotationValue);
    }

    if (req.body.orderValue !== undefined && Number(req.body.orderValue) >= 0) {
      currentData.orderValue = Number(req.body.orderValue);
    }
    if (houseStage) {
      currentData.houseStage = houseStage;
    }
    if (requirement) {
      currentData.requirement = requirement;
    }


    // Build discussion notes snippet
    const newNote = `[${todayStr}] ${outcome || 'Follow-up'}: ${discussionNotes || 'Discussion recorded'}`;
    currentData.lastReason = newNote;
    currentData.notes = currentData.notes ? `${currentData.notes}\n${newNote}` : newNote;

    customer.data = currentData;
    customer.markModified('data');
    await customer.save();

    // keep the Lost Sales report right even if the follow-up second step is skipped
    if (isLostStatus || wasLost) {
      await syncCustomerLostSaleStatus(customer, currentData, req.user);
    }
    await syncCustomerCommission(customer, currentData, req.user);

    res.status(200).json({
      success: true,
      message: `Follow-up activity logged for ${currentData.customerName || 'customer'}`,
      data: extractCustomerData(customer),
    });
  } catch (error) {
    return sendServerError(res, error, 'logFollowupActivity', 'Failed to log follow-up activity.');
  }
};
