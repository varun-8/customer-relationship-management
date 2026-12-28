/**
 * Referrers (architects, engineers, masons…), the commission their orders earn, and what has been paid.
 *
 * Money rules in one place:
 *   earned  = pending + approved commission (cancelled ones do not count)
 *   owed    = approved commission - payouts that have not been voided   (negative means overpaid)
 * Only the owner and admins approve commission, change rates and record payments. Anyone with the
 * "Referrers" menu can read and edit the basic details. Salespersons can only pick or quickly add a referrer.
 */
const Referrer = require('../models/Referrer');
const Commission = require('../models/Commission');
const Payout = require('../models/Payout');
const Customer = require('../models/Customer');
const Sequence = require('../models/Sequence');
const { generateNextId } = require('../utils/idGenerator');
const { toDateString } = require('../utils/date');
const { escapeRegex } = require('../utils/text');
const {
  REFERRER_TYPES,
  getSettings,
  saveSettings,
  normalizeRule,
  resolveRule,
  computeAmount,
  phoneKeyOf,
  round2,
} = require('../utils/commission');

const CODE_KEY = 'referrer_id';
const isFinance = (req) => req.user && (req.user.role === 'owner' || req.user.role === 'admin');
const hasMenu = (req) => isFinance(req) || (Array.isArray(req.user?.allowedMenus) && req.user.allowedMenus.includes('referrers'));
const fail = (res, status, message, extra = {}) => res.status(status).json({ success: false, message, ...extra });
const money = (n) => round2(Number(n) || 0);
const who = (req) => req.user?.name || 'Staff';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/* ---------------------------------------------------------------- codes */
const ensureCodeSequence = async () => {
  try {
    await Sequence.updateOne(
      { key: CODE_KEY },
      { $setOnInsert: { key: CODE_KEY, prefix: 'REF-', padding: 4, currentValue: 0, startValue: 1, step: 1, description: 'Referrer code counter' } },
      { upsert: true }
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
};

const syncCodeSequence = async () => {
  const [row] = await Referrer.aggregate([
    { $project: { n: { $convert: { input: { $getField: { field: 'match', input: { $regexFind: { input: '$code', regex: '\\d+' } } } }, to: 'long', onError: 0, onNull: 0 } } } },
    { $group: { _id: null, max: { $max: '$n' } } },
  ]);
  await Sequence.updateOne({ key: CODE_KEY }, { $max: { currentValue: Number(row?.max || 0) } });
};

const createWithCode = async (build) => {
  await ensureCodeSequence();
  for (let attempt = 1; ; attempt += 1) {
    const { id } = await generateNextId(CODE_KEY);
    try {
      return await build(id);
    } catch (error) {
      const codeTaken = error?.code === 11000 && /code/.test(JSON.stringify(error.keyPattern || error.message)) && !/phoneKey/.test(JSON.stringify(error.keyPattern || error.message));
      if (!codeTaken || attempt >= 6) throw error;
      await syncCodeSequence();
    }
  }
};

/* ---------------------------------------------------------------- money per referrer */
const groupMoney = async (match = {}) => {
  const [commissions, payouts, leads] = await Promise.all([
    Commission.aggregate([
      { $match: match.referrerCode ? { referrerCode: match.referrerCode } : {} },
      {
        $group: {
          _id: { code: '$referrerCode', status: '$status' },
          amount: { $sum: '$amount' },
          orderValue: { $sum: '$orderValue' },
          count: { $sum: 1 },
          review: { $sum: { $cond: ['$needsReview', 1, 0] } },
        },
      },
    ]),
    Payout.aggregate([
      { $match: { voided: { $ne: true }, ...(match.referrerCode ? { referrerCode: match.referrerCode } : {}) } },
      { $group: { _id: '$referrerCode', amount: { $sum: '$amount' }, count: { $sum: 1 }, last: { $max: '$date' } } },
    ]),
    Customer.aggregate([
      { $match: { 'data.referrer': match.referrerCode || { $type: 'string', $ne: '' } } },
      {
        $group: {
          _id: '$data.referrer',
          leads: { $sum: 1 },
          orders: { $sum: { $cond: [{ $in: [{ $ifNull: ['$data.status', '$status'] }, require('../utils/status').CONFIRMED_STATUS_VALUES] }, 1, 0] } },
        },
      },
    ]),
  ]);

  const out = new Map();
  const row = (code) => {
    if (!out.has(code)) out.set(code, { leads: 0, orders: 0, orderValue: 0, pending: 0, approved: 0, paid: 0, pendingCount: 0, needsReview: 0, payouts: 0, lastPaidOn: '' });
    return out.get(code);
  };
  for (const l of leads) {
    const r = row(l._id);
    r.leads = l.leads;
    r.orders = l.orders;
  }
  for (const c of commissions) {
    const r = row(c._id.code);
    if (c._id.status === 'pending') {
      r.pending += c.amount;
      r.pendingCount += c.count;
    }
    if (c._id.status === 'approved') r.approved += c.amount;
    if (c._id.status !== 'cancelled') r.orderValue += c.orderValue;
    r.needsReview += c.review;
  }
  for (const p of payouts) {
    const r = row(p._id);
    r.paid += p.amount;
    r.payouts = p.count;
    r.lastPaidOn = p.last || '';
  }
  for (const r of out.values()) {
    r.pending = money(r.pending);
    r.approved = money(r.approved);
    r.paid = money(r.paid);
    r.orderValue = money(r.orderValue);
    r.earned = money(r.pending + r.approved);
    r.owed = money(r.approved - r.paid);
  }
  return out;
};

const EMPTY_MONEY = { leads: 0, orders: 0, orderValue: 0, pending: 0, approved: 0, paid: 0, pendingCount: 0, needsReview: 0, payouts: 0, lastPaidOn: '', earned: 0, owed: 0 };

/* ---------------------------------------------------------------- recalculation */
/** Pending commission follows the current rates. Approved commission and manual amounts are never touched. */
const recalculatePending = async (user, referrerCode) => {
  const settings = await getSettings();
  const query = { status: 'pending', $or: [{ manualAmount: null }, { manualAmount: { $exists: false } }] };
  if (referrerCode) query.referrerCode = referrerCode;
  const rows = await Commission.find(query);
  const referrers = new Map((await Referrer.find({ code: { $in: [...new Set(rows.map((c) => c.referrerCode))] } })).map((r) => [r.code, r]));
  let changed = 0;
  for (const c of rows) {
    const referrer = referrers.get(c.referrerCode);
    if (!referrer) continue;
    const { rule, source } = resolveRule(referrer, settings);
    const amount = computeAmount(c.orderValue, rule, { minOrderValue: settings.minOrderValue });
    if (amount === c.amount) continue;
    c.history.push({ at: new Date(), by: user?.name || 'System', action: 'rate changed', note: `₹${c.amount} to ₹${amount}`, amount });
    c.amount = amount;
    c.rule = { ...rule, source };
    await c.save();
    changed += 1;
  }
  return changed;
};

/* ---------------------------------------------------------------- referrers */
const view = (r, money = EMPTY_MONEY, includeRates = false) => ({
  code: r.code,
  name: r.name,
  phone: r.phone,
  type: r.type,
  firm: r.firm,
  area: r.area,
  upiId: r.upiId,
  notes: r.notes,
  active: r.active,
  verified: r.verified,
  createdBy: r.createdBy?.name,
  createdAt: r.createdAt,
  ...(includeRates ? { rule: r.rule } : {}),
  ...money,
});

// Everyone signed in: the list the lead form picks from. No rates, no money.
exports.getOptions = async (req, res) => {
  try {
    const [settings, rows] = await Promise.all([getSettings(), Referrer.find({ active: true }).sort({ name: 1 }).select('code name type phone verified').lean()]);
    res.json({ success: true, data: { enabled: settings.enabled, types: settings.types, referrers: rows } });
  } catch (error) {
    fail(res, 500, error.message);
  }
};

// Anyone signed in can add a referrer (a salesperson meeting an architect at the counter). Theirs wait for the owner.
exports.createReferrer = async (req, res) => {
  try {
    const asText = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
    const name = asText(req.body.name);
    const phone = asText(req.body.phone);
    const key = phoneKeyOf(phone);
    if (!name) return fail(res, 400, 'Enter the referrer\'s name.');
    if (key.length < 10) return fail(res, 400, 'Enter a 10-digit mobile number.');

    const existing = await Referrer.findOne({ phoneKey: key }).select('code name type phone active').lean();
    if (existing) return fail(res, 409, `${existing.name} (${existing.code}) already has this mobile number.`, { existing });

    const settings = await getSettings();
    const type = asText(req.body.type).slice(0, 40) || settings.types[0] || 'Architect';
    const trusted = hasMenu(req);
    const doc = {
      name,
      phone,
      phoneKey: key,
      type,
      firm: asText(req.body.firm),
      area: asText(req.body.area),
      notes: asText(req.body.notes),
      upiId: asText(req.body.upiId),
      verified: trusted,
      createdBy: { userId: req.user?._id, name: who(req), role: req.user?.role || 'employee' },
    };
    const created = await createWithCode((code) => Referrer.create({ ...doc, code }));
    res.status(201).json({ success: true, message: trusted ? `${name} added as ${created.code}` : `${name} added. The owner will confirm them before any commission is paid.`, data: view(created) });
  } catch (error) {
    if (error?.code === 11000) return fail(res, 409, 'A referrer with this mobile number already exists.');
    if (error?.name === 'ValidationError') return fail(res, 400, Object.values(error.errors)[0]?.message || error.message);
    fail(res, 500, error.message);
  }
};

exports.listReferrers = async (req, res) => {
  try {
    const { search = '', type = '', status = '' } = req.query;
    const query = {};
    if (type) query.type = String(type);
    if (status === 'inactive') query.active = false;
    if (status === 'active') query.active = true;
    if (status === 'unverified') query.verified = false;
    if (search) {
      const rx = new RegExp(escapeRegex(String(search).trim()), 'i');
      query.$or = [{ name: rx }, { code: rx }, { phone: rx }, { firm: rx }, { area: rx }];
    }
    const [rows, money] = await Promise.all([Referrer.find(query).sort({ createdAt: -1 }).lean(), groupMoney()]);
    const data = rows.map((r) => view(r, money.get(r.code) || EMPTY_MONEY, isFinance(req)));
    res.json({ success: true, data });
  } catch (error) {
    fail(res, 500, error.message);
  }
};

const leadRow = (c) => {
  const d = c.data instanceof Map ? Object.fromEntries(c.data) : c.data || {};
  return {
    customerId: c.customerId,
    name: d.customerName || '',
    phone: d.phone || '',
    status: d.status || c.status || '',
    salesperson: d.salesperson || '',
    entryDate: d.entryDate || '',
    quotationValue: Number(d.quotationValue) || 0,
    orderValue: Number(d.orderValue) || 0,
  };
};

exports.getReferrer = async (req, res) => {
  try {
    const referrer = await Referrer.findOne({ code: req.params.code }).lean();
    if (!referrer) return fail(res, 404, 'Referrer not found.');
    const [money, leads, commissions, payouts] = await Promise.all([
      groupMoney({ referrerCode: referrer.code }),
      Customer.find({ 'data.referrer': referrer.code }).sort({ createdAt: -1 }).limit(400).select('customerId status data createdAt').lean(),
      Commission.find({ referrerCode: referrer.code }).sort({ createdAt: -1 }).lean(),
      Payout.find({ referrerCode: referrer.code }).sort({ date: -1, createdAt: -1 }).lean(),
    ]);
    res.json({
      success: true,
      data: {
        referrer: view(referrer, money.get(referrer.code) || EMPTY_MONEY, isFinance(req)),
        leads: leads.map(leadRow),
        commissions,
        payouts,
      },
    });
  } catch (error) {
    fail(res, 500, error.message);
  }
};

exports.updateReferrer = async (req, res) => {
  try {
    const referrer = await Referrer.findOne({ code: req.params.code });
    if (!referrer) return fail(res, 404, 'Referrer not found.');
    const b = req.body || {};

    if ((b.rule !== undefined || b.verified !== undefined) && !isFinance(req)) {
      return fail(res, 403, 'Only the owner or an admin can change rates or confirm a referrer.');
    }

    for (const field of ['name', 'type', 'firm', 'area', 'upiId', 'notes']) {
      if (typeof b[field] === 'string' || typeof b[field] === 'number') referrer[field] = String(b[field]).trim();
    }
    if (!referrer.name) return fail(res, 400, 'Enter the referrer\'s name.');
    if (b.active !== undefined) referrer.active = Boolean(b.active);
    if (b.phone !== undefined) {
      const key = phoneKeyOf(b.phone);
      if (key.length < 10) return fail(res, 400, 'Enter a 10-digit mobile number.');
      const clash = await Referrer.findOne({ phoneKey: key, code: { $ne: referrer.code } }).select('code name').lean();
      if (clash) return fail(res, 409, `${clash.name} (${clash.code}) already has this mobile number.`);
      referrer.phone = String(b.phone).trim();
      referrer.phoneKey = key;
    }
    let rateChanged = false;
    if (b.rule !== undefined) {
      if (b.rule === null || b.rule.mode === 'default') {
        referrer.rule = { mode: 'default', rate: 0, slabs: [], cap: null };
      } else {
        referrer.rule = normalizeRule(b.rule, { label: 'Rate' });
      }
      rateChanged = true;
    }
    if (b.verified !== undefined) referrer.verified = Boolean(b.verified);
    if (b.type !== undefined) rateChanged = true;

    await referrer.save();
    // names shown on commission rows follow the referrer
    await Commission.updateMany({ referrerCode: referrer.code }, { $set: { referrerName: referrer.name } });
    const changed = rateChanged ? await recalculatePending(req.user, referrer.code) : 0;
    res.json({ success: true, message: 'Referrer updated.', recalculated: changed, data: view(referrer.toObject(), EMPTY_MONEY, isFinance(req)) });
  } catch (error) {
    if (error?.code === 11000) return fail(res, 409, 'A referrer with this mobile number already exists.');
    if (error?.name === 'ValidationError') return fail(res, 400, Object.values(error.errors)[0]?.message || error.message);
    if (/rate|band|cap|percentage|choose/i.test(error.message)) return fail(res, 400, error.message);
    fail(res, 500, error.message);
  }
};

/* ---------------------------------------------------------------- commission */
exports.listCommissions = async (req, res) => {
  try {
    const { status = '', referrer = '', search = '', month = '' } = req.query;
    const query = {};
    if (status) query.status = String(status);
    if (referrer) query.referrerCode = String(referrer);
    if (/^\d{4}-\d{2}$/.test(String(month))) {
      query.orderDate = new RegExp(`^${escapeRegex(String(month))}`);
    }
    if (search) {
      const rx = new RegExp(escapeRegex(String(search).trim()), 'i');
      query.$or = [{ customerName: rx }, { customerId: rx }, { referrerName: rx }, { referrerCode: rx }];
    }
    const rows = await Commission.find(query).sort({ createdAt: -1 }).limit(500).lean();

    // Enrich with linked confirmed Quotation payment balance so owners can spot unsettled orders before approving
    let payByCustomerRef = new Map();
    const custRefs = rows.map((r) => r.customerRef).filter(Boolean);
    if (custRefs.length > 0) {
      try {
        const Quotation = require('../models/Quotation');
        const quotes = await Quotation.find({
          customerRef: { $in: custRefs },
          status: 'accepted',
        })
          .sort({ updatedAt: -1 })
          .select('customerRef number total orderConfirmation')
          .lean();
        for (const q of quotes) {
          const key = String(q.customerRef);
          if (!payByCustomerRef.has(key)) {
            const total = Number(q.total || 0);
            const adv = Number(q.orderConfirmation?.advancePaid || 0);
            const hasConfirm = Boolean(q.orderConfirmation?.confirmedAt);
            const bal = hasConfirm
              ? Number(q.orderConfirmation?.balanceDue ?? Math.max(0, total - adv))
              : null;
            payByCustomerRef.set(key, {
              quoteNumber: q.number,
              total,
              advancePaid: adv,
              balanceDue: bal,
              confirmed: hasConfirm,
            });
          }
        }
      } catch (e) {}
    }

    const enriched = rows.map((r) => ({
      ...r,
      orderPayment: r.customerRef ? payByCustomerRef.get(String(r.customerRef)) || null : null,
    }));

    res.json({ success: true, data: enriched });
  } catch (error) {
    fail(res, 500, error.message);
  }
};

// Moves commission from "pending" to "approved" (owed). By list of ids, or everything pending for one referrer.
exports.approveCommissions = async (req, res) => {
  try {
    const { ids, referrerCode } = req.body || {};
    const query = { status: 'pending' };
    if (Array.isArray(ids) && ids.length > 0) query._id = { $in: ids.slice(0, 500).filter((id) => typeof id === 'string' && /^[0-9a-fA-F]{24}$/.test(id)) };
    else if (referrerCode) query.referrerCode = String(referrerCode);
    else return fail(res, 400, 'Choose which commission to approve.');

    const rows = await Commission.find(query);
    const referrers = new Map((await Referrer.find({ code: { $in: [...new Set(rows.map((c) => c.referrerCode))] } }).select('code verified name').lean()).map((r) => [r.code, r]));
    const skipped = [];
    let approved = 0;
    let total = 0;
    for (const c of rows) {
      const ref = referrers.get(c.referrerCode);
      if (!ref || !ref.verified) {
        skipped.push({ id: c._id, customerId: c.customerId, reason: 'The referrer has not been confirmed yet' });
        continue;
      }
      if (!(c.amount > 0)) {
        skipped.push({ id: c._id, customerId: c.customerId, reason: 'The commission is zero. Set a rate first' });
        continue;
      }
      c.status = 'approved';
      c.needsReview = false;
      c.approvedAt = new Date();
      c.approvedBy = who(req);
      c.history.push({ at: new Date(), by: who(req), action: 'approved', note: '', amount: c.amount });
      await c.save();
      approved += 1;
      total += c.amount;
    }
    res.json({ success: true, message: `${approved} commission${approved === 1 ? '' : 's'} approved (₹${money(total).toLocaleString('en-IN')}).`, approved, total: money(total), skipped });
  } catch (error) {
    fail(res, 500, error.message);
  }
};

exports.unapproveCommission = async (req, res) => {
  try {
    const c = await Commission.findById(req.params.id);
    if (!c) return fail(res, 404, 'Commission not found.');
    if (c.status !== 'approved') return fail(res, 400, 'Only an approved commission can be taken back.');
    c.status = 'pending';
    c.approvedAt = undefined;
    c.approvedBy = undefined;
    c.history.push({ at: new Date(), by: who(req), action: 'approval withdrawn', note: String(req.body?.note || ''), amount: c.amount });
    await c.save();
    res.json({ success: true, message: 'Approval withdrawn.', data: c });
  } catch (error) {
    fail(res, 500, error.message);
  }
};

// Owner overrides the calculated amount (a special deal), with a reason. `amount: null` goes back to the rate.
exports.setCommissionAmount = async (req, res) => {
  try {
    const c = await Commission.findById(req.params.id);
    if (!c) return fail(res, 404, 'Commission not found.');
    if (c.status === 'cancelled') return fail(res, 400, 'This commission was cancelled.');
    const note = String(req.body?.note || '').trim();
    if (note.length < 3) return fail(res, 400, 'Write a short reason for the change.');

    const before = c.amount;
    if (req.body.amount === null) {
      const referrer = await Referrer.findOne({ code: c.referrerCode });
      const settings = await getSettings();
      const { rule, source } = resolveRule(referrer, settings);
      c.manualAmount = null;
      c.amount = computeAmount(c.orderValue, rule, { minOrderValue: settings.minOrderValue });
      c.rule = { ...rule, source };
    } else {
      const amount = Number(req.body.amount);
      if (!Number.isFinite(amount) || amount < 0 || amount > 1e10) return fail(res, 400, 'Enter an amount of zero or more.');
      c.manualAmount = money(amount);
      c.amount = money(amount);
      c.rule.source = 'manual';
    }
    if (c.status === 'approved') c.needsReview = false;
    c.history.push({ at: new Date(), by: who(req), action: 'amount set', note: `${note} (₹${before} to ₹${c.amount})`, amount: c.amount });
    await c.save();
    res.json({ success: true, message: 'Commission updated.', data: c });
  } catch (error) {
    fail(res, 500, error.message);
  }
};

/* ---------------------------------------------------------------- payouts */
exports.createPayout = async (req, res) => {
  try {
    const referrer = await Referrer.findOne({ code: req.params.code }).lean();
    if (!referrer) return fail(res, 404, 'Referrer not found.');
    if (!referrer.verified) return fail(res, 400, 'Confirm this referrer before recording a payment.');

    const amount = Number(req.body.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1e10) return fail(res, 400, 'Enter an amount more than zero.');
    const date = req.body.date ? String(req.body.date).slice(0, 10) : toDateString(new Date());
    if (!DATE_RE.test(date)) return fail(res, 400, 'The date must look like 2026-04-01.');
    const mode = ['cash', 'upi', 'bank', 'cheque', 'other'].includes(req.body.mode) ? req.body.mode : 'cash';

    const payout = await Payout.create({
      referrerCode: referrer.code,
      referrerName: referrer.name,
      date,
      amount: money(amount),
      mode,
      reference: req.body.reference,
      note: req.body.note,
      createdBy: { userId: req.user?._id, name: who(req) },
    });
    const m = (await groupMoney({ referrerCode: referrer.code })).get(referrer.code) || EMPTY_MONEY;
    res.status(201).json({ success: true, message: `₹${money(amount).toLocaleString('en-IN')} paid to ${referrer.name}.`, data: payout, owed: m.owed });
  } catch (error) {
    if (error?.name === 'ValidationError') return fail(res, 400, Object.values(error.errors)[0]?.message || error.message);
    fail(res, 500, error.message);
  }
};

exports.voidPayout = async (req, res) => {
  try {
    const payout = await Payout.findById(req.params.id);
    if (!payout) return fail(res, 404, 'Payment not found.');
    if (payout.voided) return fail(res, 400, 'This payment was already cancelled.');
    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 3) return fail(res, 400, 'Write a short reason.');
    payout.voided = true;
    payout.voidReason = reason;
    payout.voidedAt = new Date();
    payout.voidedBy = who(req);
    await payout.save();
    res.json({ success: true, message: 'Payment cancelled. It no longer counts as paid.', data: payout });
  } catch (error) {
    fail(res, 500, error.message);
  }
};

/* ---------------------------------------------------------------- settings, summary, worklist */
exports.getCommissionSettings = async (req, res) => {
  try {
    res.json({ success: true, data: await getSettings() });
  } catch (error) {
    fail(res, 500, error.message);
  }
};

exports.updateCommissionSettings = async (req, res) => {
  try {
    const data = await saveSettings(req.body || {});
    const changed = await recalculatePending(req.user);
    res.json({ success: true, message: changed > 0 ? `Saved. ${changed} pending commission${changed === 1 ? '' : 's'} updated to the new rates.` : 'Saved.', recalculated: changed, data });
  } catch (error) {
    fail(res, 400, error.message);
  }
};

exports.getSummary = async (req, res) => {
  try {
    const [money_, referrers] = await Promise.all([groupMoney(), Referrer.find({}).select('code name type').lean()]);
    const names = new Map(referrers.map((r) => [r.code, r]));
    let pendingAmount = 0;
    let pendingCount = 0;
    let owed = 0;
    let overpaid = 0;
    let review = 0;
    const rows = [];
    for (const [code, m] of money_) {
      pendingAmount += m.pending;
      pendingCount += m.pendingCount;
      review += m.needsReview;
      if (m.owed > 0) owed += m.owed;
      if (m.owed < 0) overpaid += -m.owed;
      const r = names.get(code);
      if (r) rows.push({ code, name: r.name, type: r.type, leads: m.leads, orders: m.orders, orderValue: m.orderValue, earned: m.earned, owed: m.owed });
    }
    rows.sort((a, b) => b.orderValue - a.orderValue || b.orders - a.orders);
    res.json({
      success: true,
      data: {
        referrers: referrers.length,
        pending: { count: pendingCount, amount: money(pendingAmount) },
        owed: money(owed),
        overpaid: money(overpaid),
        needsReview: review,
        top: rows.slice(0, 5),
      },
    });
  } catch (error) {
    fail(res, 500, error.message);
  }
};

// Old leads that came through a referral source but have no referrer filled in yet
exports.getUnassignedLeads = async (req, res) => {
  try {
    const rows = await Customer.find({
      'data.leadSource': { $regex: /engineer|contractor|builder|referr|architect|mason/i },
      $or: [{ 'data.referrer': { $exists: false } }, { 'data.referrer': '' }, { 'data.referrer': null }],
    })
      .sort({ createdAt: -1 })
      .limit(300)
      .select('customerId status data createdAt')
      .lean();
    res.json({ success: true, data: rows.map((c) => ({ ...leadRow(c), leadSource: (c.data || {}).leadSource || '' })) });
  } catch (error) {
    fail(res, 500, error.message);
  }
};

exports.REFERRER_TYPES = REFERRER_TYPES;
