const jwt = require('jsonwebtoken');
const Quotation = require('../models/Quotation');
const Customer = require('../models/Customer');
const SystemSetting = require('../models/SystemSetting');
const Branding = require('../models/Branding');
const { generateNextId } = require('../utils/idGenerator');
const { syncCustomerCommission } = require('../utils/commissionSync');
const { getJwtSecret } = require('../utils/secrets');
const { toDateString } = require('../utils/date');
const { SETTINGS_KEY, DEFAULT_SETTINGS, getSettings, sanitizeTemplate, safeSignatureDataUrl, computeQuotation } = require('../utils/quotation');
const { renderQuotationHtml } = require('../utils/quotationHtml');

const fail = (res, message, code = 400) => res.status(code).json({ success: false, message });

// Turns an unexpected exception into a safe answer: bad ids and duplicates get their own plain message,
// and anything else is logged here and reported without internal details.
const serverFail = (res, e) => {
  if (e && e.name === 'CastError') return res.status(404).json({ success: false, message: 'That record was not found.' });
  if (e && e.code === 11000) return res.status(409).json({ success: false, message: 'Something with the same name already exists. Use a different name.' });
  if (e && e.name === 'ValidationError') return res.status(400).json({ success: false, message: Object.values(e.errors || {}).map((x) => x.message).join(' ') || 'Some details are not valid.' });
  console.error('Quotation/catalog error:', e);
  return res.status(500).json({ success: false, message: 'The server could not complete that. Nothing was changed. Please try again.' });
};
const isPrivileged = (u) => u && (u.role === 'owner' || u.role === 'admin');
const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const asData = (c) => (c?.data instanceof Map ? Object.fromEntries(c.data) : (c?.data || {}));
const EARLY_STAGES = ['New Lead', 'Newly Contacted', 'Follow-up', 'Requirement Collected'];

const canSee = (user, q) => isPrivileged(user) || String(q.createdBy?.userId || '') === String(user._id);

const addDays = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toDateString(d);
};

/** Does this quote need the owner to approve the discount? */
const approvalFor = (settings, totals, user, previous) => {
  const needs = settings.requireApproval && totals.discountPct > Number(settings.approvalThresholdPct || 0);
  if (!needs) return { status: 'not_required', requestedBy: '', decidedBy: '', note: '' };
  if (isPrivileged(user)) return { status: 'approved', requestedBy: user.name || '', decidedBy: user.name || '', decidedAt: new Date(), note: 'Approved by owner' };
  // an unchanged, already approved discount stays approved
  if (previous?.approval?.status === 'approved' && Number(previous.discountPct) >= totals.discountPct) return previous.approval.toObject ? previous.approval.toObject() : previous.approval;
  return { status: 'pending', requestedBy: user.name || '', decidedBy: '', note: '' };
};

// ---------- settings ----------
exports.getQuotationSettings = async (req, res) => {
  try {
    res.json({ success: true, data: await getSettings() });
  } catch (e) {
    serverFail(res, e);
  }
};

exports.updateQuotationSettings = async (req, res) => {
  try {
    const b = req.body || {};
    const next = {};
    const text = (key, max) => { if (b[key] !== undefined) { if (typeof b[key] !== 'string' || b[key].length > max) return `${key} is too long.`; next[key] = b[key].trim(); } return null; };
    const pct = (key) => { if (b[key] !== undefined) { const v = Number(b[key]); if (!Number.isFinite(v) || v < 0 || v > 100) return `${key} must be between 0 and 100.`; next[key] = v; } return null; };
    const errors = [text('prefix', 10), text('currencySymbol', 4), text('taxLabel', 20), text('terms', 2000), text('footerNote', 300), pct('defaultTaxPct'), pct('approvalThresholdPct'), pct('defaultWastagePct')].filter(Boolean);
    if (errors.length) return fail(res, errors[0]);
    if (b.prefix !== undefined && !/^[A-Za-z0-9-]{0,10}$/.test(next.prefix)) return fail(res, 'The quotation prefix can use letters, numbers and dashes only.');
    if (b.validityDays !== undefined) {
      const v = Number(b.validityDays);
      if (!Number.isInteger(v) || v < 1 || v > 365) return fail(res, 'Validity must be a whole number of days from 1 to 365.');
      next.validityDays = v;
    }
    if (b.requireApproval !== undefined) next.requireApproval = Boolean(b.requireApproval);
    const current = await getSettings();
    if (b.template !== undefined) {
      const parsedTpl = sanitizeTemplate(b.template, current.template);
      if (parsedTpl.error) return fail(res, parsedTpl.error);
      next.template = parsedTpl.value;
    }
    const merged = { ...current, ...next };
    await SystemSetting.updateOne({ key: SETTINGS_KEY }, { $set: { value: merged } }, { upsert: true });
    res.json({ success: true, data: merged });
  } catch (e) {
    serverFail(res, e);
  }
};

// ---------- list / read ----------
exports.listQuotations = async (req, res) => {
  try {
    const { status, approval, customerRef, customerId, search, salesperson, month } = req.query;
    const query = {};
    if (!isPrivileged(req.user)) query['createdBy.userId'] = req.user._id;
    if (typeof status === 'string' && ['draft', 'sent', 'accepted', 'declined'].includes(status)) query.status = status;
    if (typeof approval === 'string' && ['pending', 'approved', 'rejected', 'not_required'].includes(approval)) query['approval.status'] = approval;
    if (typeof customerRef === 'string' && /^[0-9a-fA-F]{24}$/.test(customerRef)) query.customerRef = customerRef;
    if (typeof customerId === 'string' && customerId.trim()) query.customerId = customerId.trim().slice(0, 40);
    if (typeof salesperson === 'string' && salesperson.trim() && salesperson !== 'all') {
      const rx = new RegExp(`^${salesperson.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 60)}$`, 'i');
      query.salesperson = rx;
    }
    if (typeof month === 'string' && /^\d{4}-\d{2}$/.test(month)) {
      const [y, m] = month.split('-').map(Number);
      const start = new Date(y, m - 1, 1);
      const end = new Date(y, m, 1);
      query.createdAt = { $gte: start, $lt: end };
    }
    if (typeof search === 'string' && search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 60), 'i');
      query.$or = [{ customerName: rx }, { number: rx }, { phone: rx }];
    }
    const rows = await Quotation.find(query).sort({ createdAt: -1 }).limit(300).lean();
    res.json({ success: true, data: rows });
  } catch (e) {
    serverFail(res, e);
  }
};

exports.getQuotation = async (req, res) => {
  try {
    const q = await Quotation.findById(req.params.id).lean();
    if (!q || !canSee(req.user, q)) return fail(res, 'Quotation not found', 404);
    res.json({ success: true, data: q });
  } catch (e) {
    serverFail(res, e);
  }
};

// ---------- create / update ----------
const resolveCustomer = async (body) => {
  let customer = null;
  if (typeof body.customerRef === 'string' && /^[0-9a-fA-F]{24}$/.test(body.customerRef)) customer = await Customer.findById(body.customerRef);
  if (!customer && typeof body.customerId === 'string' && body.customerId.trim()) customer = await Customer.findOne({ customerId: body.customerId.trim() });
  return customer;
};

exports.createQuotation = async (req, res) => {
  try {
    const body = req.body || {};
    const settings = await getSettings();
    const calc = computeQuotation(body.lines, {
      discountType: body.discountType === 'amount' ? 'amount' : 'percent',
      discountValue: body.discountValue,
      additionalCharges: body.additionalCharges,
    });
    if (calc.error) return fail(res, calc.error);

    const customer = await resolveCustomer(body);
    const d = customer ? asData(customer) : {};
    const customerName = clean(d.customerName || body.customerName, 120);
    if (!customerName) return fail(res, 'Choose the customer for this quotation.');

    const seq = await generateNextId('quotation_no');
    const number = `${settings.prefix || ''}${String(seq.number).padStart(5, '0')}`;
    const validUntil = typeof body.validUntil === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.validUntil) ? body.validUntil : addDays(settings.validityDays);
    if (validUntil < toDateString(new Date())) return fail(res, 'The valid-until date cannot be in the past.');

    const doc = new Quotation({
      number,
      baseNumber: number,
      revision: 0,
      customerRef: customer?._id,
      customerId: customer?.customerId || clean(body.customerId, 40),
      customerName,
      phone: clean(body.phone !== undefined ? body.phone : d.phone, 30),
      siteLocation: clean(body.siteLocation !== undefined ? body.siteLocation : d.location, 160),
      salesperson: clean(body.salesperson !== undefined ? body.salesperson : d.salesperson, 80) || req.user.name || '',
      lines: calc.lines,
      additionalCharges: calc.additionalCharges,
      discountType: body.discountType === 'amount' ? 'amount' : 'percent',
      discountValue: Math.max(Number(body.discountValue) || 0, 0),
      ...calc.totals,
      validUntil,
      notes: clean(body.notes, 1000),
      terms: typeof body.terms === 'string' ? clean(body.terms, 2000) : settings.terms,
      documentTitle: typeof body.documentTitle === 'string' ? clean(body.documentTitle, 40) : '',
      createdBy: { userId: req.user._id, name: req.user.name || 'Staff', role: req.user.role || 'employee' },
    });
    doc.approval = approvalFor(settings, calc.totals, req.user, null);
    await doc.save();
    res.status(201).json({ success: true, data: doc });
  } catch (e) {
    serverFail(res, e);
  }
};

exports.updateQuotation = async (req, res) => {
  try {
    const q = await Quotation.findById(req.params.id);
    if (!q || !canSee(req.user, q)) return fail(res, 'Quotation not found', 404);
    if (q.status !== 'draft') return fail(res, 'Only a draft quotation can be edited. Duplicate it to make changes.', 409);
    const body = req.body || {};
    const settings = await getSettings();
    const calc = computeQuotation(body.lines ?? q.lines.map((l) => l.toObject()), {
      discountType: (body.discountType ?? q.discountType) === 'amount' ? 'amount' : 'percent',
      discountValue: body.discountValue ?? q.discountValue,
      additionalCharges: body.additionalCharges ?? (q.additionalCharges || []).map((c) => (c.toObject ? c.toObject() : c)),
    });
    if (calc.error) return fail(res, calc.error);

    // the approval is judged against the discount as it was BEFORE this edit
    const before = { approval: q.approval, discountPct: q.discountPct };
    q.lines = calc.lines;
    q.additionalCharges = calc.additionalCharges;
    q.discountType = (body.discountType ?? q.discountType) === 'amount' ? 'amount' : 'percent';
    q.discountValue = Math.max(Number(body.discountValue ?? q.discountValue) || 0, 0);
    Object.assign(q, calc.totals);
    if (body.notes !== undefined) q.notes = clean(body.notes, 1000);
    if (body.terms !== undefined) q.terms = clean(body.terms, 2000);
    if (body.documentTitle !== undefined) q.documentTitle = clean(body.documentTitle, 40);
    if (body.phone !== undefined) q.phone = clean(body.phone, 30);
    if (body.siteLocation !== undefined) q.siteLocation = clean(body.siteLocation, 160);
    if (body.salesperson !== undefined) q.salesperson = clean(body.salesperson, 80);
    if (typeof body.validUntil === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.validUntil)) {
      if (body.validUntil !== q.validUntil && body.validUntil < toDateString(new Date())) return fail(res, 'The valid-until date cannot be in the past.');
      q.validUntil = body.validUntil;
    }
    q.approval = approvalFor(settings, calc.totals, req.user, before);
    await q.save();
    res.json({ success: true, data: q });
  } catch (e) {
    serverFail(res, e);
  }
};

exports.deleteQuotation = async (req, res) => {
  try {
    const q = await Quotation.findById(req.params.id);
    if (!q || !canSee(req.user, q)) return fail(res, 'Quotation not found', 404);
    if (!isPrivileged(req.user) && q.status !== 'draft') return fail(res, 'Only a draft quotation can be deleted.', 403);
    await q.deleteOne();
    res.json({ success: true });
  } catch (e) {
    serverFail(res, e);
  }
};

// ---------- approval + status ----------
exports.decideApproval = async (req, res) => {
  try {
    const decision = req.body?.decision;
    if (!['approved', 'rejected'].includes(decision)) return fail(res, 'Choose approve or reject.');
    const q = await Quotation.findById(req.params.id);
    if (!q) return fail(res, 'Quotation not found', 404);
    if (q.approval.status !== 'pending') return fail(res, 'This quotation is not waiting for approval.', 409);
    q.approval.status = decision;
    q.approval.decidedBy = req.user.name || '';
    q.approval.decidedAt = new Date();
    q.approval.note = clean(req.body?.note, 300);
    await q.save();
    res.json({ success: true, data: q });
  } catch (e) {
    serverFail(res, e);
  }
};

/** The customer's record shows the quotation amount, and an early-stage lead moves to the Quotation stage. */
const syncCustomer = async (q) => {
  if (!q.customerRef) return;
  try {
    const c = await Customer.findById(q.customerRef);
    if (!c) return;
    const d = asData(c);
    d.quotationValue = q.total;
    d.quotationNumber = q.number;
    const stage = d.status || c.status;
    if (EARLY_STAGES.includes(stage)) { d.status = 'Quotation'; c.status = 'Quotation'; }
    c.data = d;
    c.markModified('data');
    await c.save();
  } catch (err) {
    console.warn('Could not update the customer from a quotation:', err.message);
  }
};

exports.setStatus = async (req, res) => {
  try {
    const next = req.body?.status;
    if (!['draft', 'sent', 'accepted', 'declined'].includes(next)) return fail(res, 'Unknown status.');
    const q = await Quotation.findById(req.params.id);
    if (!q || !canSee(req.user, q)) return fail(res, 'Quotation not found', 404);
    if (next === 'sent' || next === 'accepted') {
      if (q.approval.status === 'pending') return fail(res, 'The discount on this quotation is waiting for the owner to approve it.', 409);
      if (q.approval.status === 'rejected') return fail(res, 'The owner did not approve this discount. Reduce the discount and save again.', 409);
    }
    if (next === 'sent' && q.status === 'draft' && q.validUntil && q.validUntil < toDateString(new Date())) return fail(res, 'This quotation has expired. Edit it and choose a new valid-until date before sending.', 409);
    if (next === 'draft' && q.status !== 'draft') return fail(res, 'A quotation that was sent cannot go back to draft. Duplicate it instead.', 409);
    if (next === 'declined' && q.signature?.signedAt) return fail(res, 'A digitally signed quotation cannot be marked as declined.', 409);
    q.status = next;
    if (next === 'sent' && !q.sentAt) q.sentAt = new Date();
    await q.save();
    if (next === 'sent' || next === 'accepted') await syncCustomer(q);
    res.json({ success: true, data: q });
  } catch (e) {
    serverFail(res, e);
  }
};

const applyCustomerSignature = async (q, body, via) => {
  if (q.status === 'declined') return { error: 'Declined quotations cannot be signed. Duplicate it to send a revised quotation.', code: 409 };
  if (q.approval?.status === 'pending') return { error: 'This quotation is waiting for owner discount approval before it can be signed.', code: 409 };
  if (q.approval?.status === 'rejected') return { error: 'The discount on this quotation was rejected. Reduce the discount first.', code: 409 };
  if (q.signature?.signedAt) return { error: 'This quotation has already been signed.', code: 409 };
  if (q.validUntil && q.validUntil < toDateString(new Date())) return { error: 'This quotation has expired. Please renew the validity date first.', code: 409 };

  const img = safeSignatureDataUrl(body?.signatureImage);
  if (!img) return { error: 'Please draw a valid signature before submitting.', code: 400 };
  const signerName = clean(body?.signerName, 80) || q.customerName || 'Customer';
  if (!signerName) return { error: 'Enter the signer name.', code: 400 };

  q.signature = {
    customerImage: img,
    signerName,
    signerPhone: clean(body?.signerPhone, 30) || q.phone || '',
    signedAt: new Date(),
    signedVia: via,
  };
  q.status = 'accepted';
  if (!q.sentAt) q.sentAt = new Date();
  await q.save();
  await syncCustomer(q);
  return { quotation: q };
};

// ---------- revisions (QT-00012 -> QT-00012-R1) ----------
exports.reviseQuotation = async (req, res) => {
  try {
    const src = await Quotation.findById(req.params.id);
    if (!src || !canSee(req.user, src)) return fail(res, 'Quotation not found', 404);
    if (src.orderConfirmation?.confirmedAt) return fail(res, 'This quotation is already converted into a confirmed order.', 409);

    const settings = await getSettings();
    const baseNumber = src.baseNumber || String(src.number || '').replace(/-R\d+$/i, '');
    const latestRev = await Quotation.findOne({ $or: [{ baseNumber }, { number: baseNumber }] })
      .sort({ revision: -1 })
      .select('revision')
      .lean();
    const nextRevision = (Number(latestRev?.revision) || 0) + 1;
    const revNumber = `${baseNumber}-R${nextRevision}`;

    const revDoc = new Quotation({
      number: revNumber,
      baseNumber,
      revision: nextRevision,
      parentQuotationId: src._id,
      previousTotal: Number(src.total) || 0,
      customerRef: src.customerRef,
      customerId: src.customerId,
      customerName: src.customerName,
      phone: src.phone,
      siteLocation: src.siteLocation,
      salesperson: src.salesperson || req.user.name || '',
      lines: (src.lines || []).map((l) => (l.toObject ? l.toObject() : l)),
      additionalCharges: (src.additionalCharges || []).map((c) => (c.toObject ? c.toObject() : c)),
      chargesTotal: src.chargesTotal || 0,
      discountType: src.discountType,
      discountValue: src.discountValue,
      subtotal: src.subtotal,
      lineDiscountTotal: src.lineDiscountTotal,
      overallDiscount: src.overallDiscount,
      discountTotal: src.discountTotal,
      discountPct: src.discountPct,
      taxTotal: src.taxTotal,
      total: src.total,
      status: 'draft',
      validUntil: addDays(settings.validityDays),
      notes: src.notes,
      terms: src.terms,
      documentTitle: src.documentTitle,
      createdBy: { userId: req.user._id, name: req.user.name || 'Staff', role: req.user.role || 'employee' },
    });
    revDoc.approval = approvalFor(settings, { discountPct: revDoc.discountPct }, req.user, null);
    await revDoc.save();

    src.supersededBy = revDoc._id;
    src.supersededByNumber = revNumber;
    await src.save();

    res.status(201).json({ success: true, data: revDoc });
  } catch (e) {
    serverFail(res, e);
  }
};

// ---------- convert accepted quote to Order Confirmed + advance/balance ----------
exports.confirmOrderFromQuotation = async (req, res) => {
  try {
    const q = await Quotation.findById(req.params.id);
    if (!q || !canSee(req.user, q)) return fail(res, 'Quotation not found', 404);
    if (q.status !== 'accepted') return fail(res, 'Mark the quotation as accepted or e-sign it before converting to an order.', 409);
    if (q.orderConfirmation?.confirmedAt) return fail(res, 'This quotation is already converted to an order.', 409);

    const advancePaid = Math.max(0, Number(req.body?.advancePaid) || 0);
    if (!Number.isFinite(advancePaid) || advancePaid > q.total) {
      return fail(res, 'Advance paid must be between 0 and the quotation total.');
    }
    const paymentMode = clean(req.body?.paymentMode, 40);
    const notes = clean(req.body?.notes, 300);
    const balanceDue = Math.max(0, Math.round(q.total - advancePaid));

    q.orderConfirmation = {
      confirmedAt: new Date(),
      confirmedBy: req.user.name || 'Staff',
      advancePaid: Math.round(advancePaid),
      balanceDue,
      paymentMode,
      notes,
    };
    await q.save();

    let customerUpdated = false;
    if (q.customerRef || q.customerId) {
      try {
        const c = q.customerRef
          ? await Customer.findById(q.customerRef)
          : await Customer.findOne({ customerId: q.customerId });
        if (c) {
          const d = asData(c);
          d.status = 'Order Confirmed';
          c.status = 'Order Confirmed';
          d.orderValue = q.total;
          d.quotationValue = q.total;
          d.quotationNumber = q.number;
          d.advancePaid = Math.round(advancePaid);
          d.balanceDue = balanceDue;
          c.data = d;
          c.markModified('data');
          await c.save();
          await syncCustomerCommission(c, d, req.user);
          customerUpdated = true;
        }
      } catch (err) {
        console.warn('Could not sync order confirmation to customer:', err.message);
      }
    }

    res.json({ success: true, data: q, customerUpdated });
  } catch (e) {
    serverFail(res, e);
  }
};

// ---------- custom template schema & JSON quotation import ----------
exports.getTemplateSchema = async (req, res) => {
  try {
    const [branding, settings] = await Promise.all([Branding.findOne().lean(), getSettings()]);
    res.json({
      success: true,
      data: {
        branding: {
          appName: branding?.appName || 'Vasantham Tiles & Sanitary Wares',
          tagline: branding?.tagline || '',
          address: branding?.address || '',
          phone: branding?.phone || '',
          gstin: branding?.gstin || '',
          hasLogo: Boolean(branding?.logoImage),
        },
        settings,
        endpoints: {
          getSchema: 'GET /api/quotations/template-schema',
          getSettings: 'GET /api/quotations/settings',
          updateTemplate: 'PUT /api/quotations/settings',
          listQuotations: 'GET /api/quotations',
          createQuotation: 'POST /api/quotations',
          importQuotation: 'POST /api/quotations/import',
          printLink: 'GET /api/quotations/:id/print-link',
          printPage: 'GET /api/quotations/public/:id/print?t=<token>',
        },
        sampleImportPayload: {
          customerName: 'Ramesh Kumar',
          phone: '9876543210',
          siteLocation: 'Madurai, Anna Nagar',
          documentTitle: 'QUOTATION',
          validUntil: addDays(settings.validityDays || 15),
          discountType: 'percent',
          discountValue: 0,
          lines: [
            {
              room: 'Living Floor',
              category: 'Tiles',
              name: 'Glazed Vitrified Tile 600x1200mm',
              size: '600x1200mm',
              unit: 'box',
              area: 500,
              wastagePct: 10,
              coveragePerUnit: 15.5,
              qty: 36,
              rate: 850,
              discountPct: 0,
              taxPct: 18,
            },
          ],
          additionalCharges: [
            { label: 'Delivery & Unloading', amount: 1500 },
          ],
          notes: 'Prices are ex-showroom.',
          terms: settings.terms,
        },
      },
    });
  } catch (e) {
    serverFail(res, e);
  }
};

exports.importQuotation = async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : null;
    if (!body) return fail(res, 'Provide a valid JSON quotation object.');

    const customerName = clean(body.customerName, 120);
    if (!customerName) return fail(res, 'customerName is required in the imported quotation.');

    if (!Array.isArray(body.lines) || body.lines.length === 0) {
      return fail(res, 'At least one item is required in "lines".');
    }

    const settings = await getSettings();
    const rawLines = body.lines.map((l) => ({
      room: clean(l?.room, 60),
      category: clean(l?.category, 60),
      name: clean(l?.name, 120),
      size: clean(l?.size, 40),
      unit: clean(l?.unit, 20) || 'nos',
      area: Number(l?.area) || 0,
      wastagePct: Number(l?.wastagePct) || 0,
      coveragePerUnit: Number(l?.coveragePerUnit) || 0,
      qty: Number(l?.qty) || 0,
      rate: Number(l?.rate) || 0,
      discountPct: Number(l?.discountPct) || 0,
      taxPct: l?.taxPct !== undefined && l?.taxPct !== null && l?.taxPct !== '' ? Number(l.taxPct) : Number(settings.defaultTaxPct || 0),
    }));

    const discountType = body.discountType === 'amount' ? 'amount' : 'percent';
    const discountValue = Number(body.discountValue) || 0;
    const additionalCharges = Array.isArray(body.additionalCharges) ? body.additionalCharges : [];

    const calc = computeQuotation(rawLines, { discountType, discountValue, additionalCharges });
    if (calc.error) return fail(res, calc.error);

    let customerDoc = null;
    if (body.customerId) {
      customerDoc = await Customer.findOne({ customerId: clean(body.customerId, 40) }).lean();
    } else if (body.customerRef && /^[0-9a-fA-F]{24}$/.test(String(body.customerRef))) {
      customerDoc = await Customer.findById(body.customerRef).lean();
    }

    const number = await generateNextId('quotation_no', { prefix: settings.prefix || 'QT-', padding: 5 });
    const rawValid = clean(body.validUntil, 10);
    const validUntil = /^\d{4}-\d{2}-\d{2}$/.test(rawValid) ? rawValid : addDays(settings.validityDays || 15);
    const needsApproval = Boolean(settings.requireApproval && calc.totals.discountPct > Number(settings.approvalThresholdPct || 0) && !isPrivileged(req.user));

    const created = await Quotation.create({
      number,
      baseNumber: number,
      revision: 0,
      customerRef: customerDoc?._id || undefined,
      customerId: customerDoc?.customerId || clean(body.customerId, 40),
      customerName,
      phone: clean(body.phone, 25),
      siteLocation: clean(body.siteLocation, 200),
      salesperson: clean(body.salesperson, 80) || req.user?.name || 'Staff',
      documentTitle: clean(body.documentTitle, 40),
      lines: calc.lines,
      additionalCharges: calc.additionalCharges || [],
      chargesTotal: calc.totals.chargesTotal || 0,
      discountType,
      discountValue,
      ...calc.totals,
      status: 'draft',
      approval: {
        status: needsApproval ? 'pending' : 'not_required',
        requestedBy: needsApproval ? (req.user?.name || 'Staff') : '',
      },
      validUntil,
      notes: clean(body.notes, 2000),
      terms: body.terms !== undefined ? clean(body.terms, 4000) : (settings.terms || ''),
      createdBy: {
        userId: req.user?._id,
        name: req.user?.name || 'Staff',
        role: req.user?.role || 'employee',
      },
    });

    res.status(201).json({ success: true, message: `Imported quotation ${created.number}.`, data: created });
  } catch (e) {
    serverFail(res, e);
  }
};

// ---------- printable page (opened from the phone or shared as a clean B&W document) ----------
exports.getPrintLink = async (req, res) => {
  try {
    const q = await Quotation.findById(req.params.id).lean();
    if (!q || !canSee(req.user, q)) return fail(res, 'Quotation not found', 404);
    const token = jwt.sign({ q: String(q._id), p: 'qprint' }, getJwtSecret(), { algorithm: 'HS256', expiresIn: '14d' });
    res.json({ success: true, data: { path: `/api/quotations/public/${q._id}/print?t=${encodeURIComponent(token)}` } });
  } catch (e) {
    serverFail(res, e);
  }
};

const verifyPublicPrintToken = (req) => {
  try {
    const decoded = jwt.verify(String(req.query.t || ''), getJwtSecret(), { algorithms: ['HS256'] });
    return decoded.p === 'qprint' && decoded.q === req.params.id;
  } catch (e) {
    return false;
  }
};

exports.printPage = async (req, res) => {
  try {
    if (!verifyPublicPrintToken(req)) return res.status(403).type('text/plain').send('This quotation link has expired. Ask for a new one.');
    const q = await Quotation.findById(req.params.id).lean();
    if (!q) return res.status(404).type('text/plain').send('Quotation not found.');
    const [branding, settings] = await Promise.all([Branding.findOne().lean(), getSettings()]);
    res.set('Cache-Control', 'no-store');
    res.type('html').send(renderQuotationHtml(q, branding || {}, settings));
  } catch (e) {
    res.status(500).type('text/plain').send('Could not open the quotation.');
  }
};

exports.DEFAULT_SETTINGS = DEFAULT_SETTINGS;
