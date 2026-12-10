const SystemSetting = require('../models/SystemSetting');
const CatalogCategory = require('../models/CatalogCategory');

const SETTINGS_KEY = 'quotation_settings';

const DEFAULT_SETTINGS = {
  prefix: 'QT-',
  validityDays: 15,
  currencySymbol: '₹',
  taxLabel: 'GST',
  defaultTaxPct: 0, // 0 = prices are quoted as they are; set 18 etc. to add tax on top
  requireApproval: true,
  approvalThresholdPct: 10, // a discount above this share of the subtotal needs the owner's approval
  defaultWastagePct: 10,
  terms: '1. Prices are valid for the period mentioned above.\n2. Delivery charges are extra unless stated.\n3. Goods once sold will not be taken back.\n4. Shade and size variation may occur between batches.',
  footerNote: 'Thank you for choosing us.',
};

// The four groups this showroom started with. They are only added once, on an empty catalog, and can be edited or removed.
const STARTER_CATEGORIES = [
  { name: 'Tiles', unit: 'box', areaBased: true, defaultWastagePct: 10, color: '#2563EB' },
  { name: 'Sanitary Ware', unit: 'nos', areaBased: false, defaultWastagePct: 0, color: '#0F766E' },
  { name: 'CP Fittings', unit: 'nos', areaBased: false, defaultWastagePct: 0, color: '#7C3AED' },
  { name: 'Adhesives', unit: 'bag', areaBased: false, defaultWastagePct: 0, color: '#D97706' },
];

const getSettings = async () => {
  const doc = await SystemSetting.findOne({ key: SETTINGS_KEY }).lean();
  return { ...DEFAULT_SETTINGS, ...(doc?.value || {}) };
};

/** Adds the starter categories the first time the catalog is opened, never again (even if the owner deletes them). */
const ensureStarterCategories = async () => {
  const done = await SystemSetting.findOne({ key: 'catalog_seeded' }).lean();
  if (done) return;
  const existing = await CatalogCategory.countDocuments();
  if (existing === 0) {
    await CatalogCategory.insertMany(
      STARTER_CATEGORIES.map((c, i) => ({ ...c, nameKey: c.name.toLowerCase(), sortOrder: i })),
      { ordered: false }
    ).catch(() => {});
  }
  await SystemSetting.updateOne({ key: 'catalog_seeded' }, { $set: { value: true } }, { upsert: true });
};

const num = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const clampPct = (v) => Math.min(Math.max(num(v), 0), 100);

/** Boxes (or units) needed for an area, including wastage. */
const qtyForArea = (area, wastagePct, coveragePerUnit) => {
  const needed = num(area) * (1 + clampPct(wastagePct) / 100);
  if (coveragePerUnit > 0) return Math.ceil(needed / coveragePerUnit - 1e-9);
  return Math.ceil(needed - 1e-9);
};

/**
 * The one place the money is worked out. The apps show the same numbers, but the server's answer is the one stored.
 * Returns { lines, totals } or { error }.
 */
const computeQuotation = (rawLines, { discountType = 'percent', discountValue = 0 } = {}) => {
  if (!Array.isArray(rawLines) || rawLines.length === 0) return { error: 'Add at least one item to the quotation.' };
  if (rawLines.length > 200) return { error: 'A quotation can have up to 200 items.' };

  const lines = [];
  let subtotal = 0;
  let lineDiscountTotal = 0;
  let netSum = 0;
  let taxSum = 0;

  for (let i = 0; i < rawLines.length; i += 1) {
    const r = rawLines[i] || {};
    const name = typeof r.name === 'string' ? r.name.trim().slice(0, 120) : '';
    if (!name) return { error: `Item ${i + 1}: enter the item name.` };
    const rate = num(r.rate, NaN);
    if (!Number.isFinite(rate) || rate < 0 || rate > 1e9) return { error: `Item ${i + 1}: enter a valid price.` };
    const area = num(r.area);
    const wastagePct = clampPct(r.wastagePct);
    const coveragePerUnit = Math.max(num(r.coveragePerUnit), 0);
    let qty = num(r.qty, NaN);
    if (area > 0) qty = qtyForArea(area, wastagePct, coveragePerUnit);
    if (!Number.isFinite(qty) || qty <= 0 || qty > 1e7) return { error: `Item ${i + 1}: enter a quantity above zero.` };
    const discountPct = clampPct(r.discountPct);
    const taxPct = clampPct(r.taxPct);

    const gross = qty * rate;
    const disc = gross * (discountPct / 100);
    const net = gross - disc;
    subtotal += gross;
    lineDiscountTotal += disc;
    netSum += net;
    taxSum += net * (taxPct / 100);

    lines.push({
      item: r.item || undefined,
      category: typeof r.category === 'string' ? r.category.trim().slice(0, 60) : '',
      name,
      size: typeof r.size === 'string' ? r.size.trim().slice(0, 40) : '',
      unit: typeof r.unit === 'string' && r.unit.trim() ? r.unit.trim().slice(0, 20) : 'nos',
      area,
      wastagePct,
      coveragePerUnit,
      qty,
      rate,
      discountPct,
      taxPct,
      amount: round2(net),
    });
  }

  let overall = 0;
  const dv = Math.max(num(discountValue), 0);
  if (discountType === 'amount') overall = Math.min(dv, netSum);
  else overall = netSum * (Math.min(dv, 100) / 100);

  // tax is charged on what the customer actually pays for
  const taxTotal = netSum > 0 ? taxSum * ((netSum - overall) / netSum) : 0;
  const discountTotal = lineDiscountTotal + overall;
  const total = netSum - overall + taxTotal;

  return {
    lines,
    totals: {
      subtotal: round2(subtotal),
      lineDiscountTotal: round2(lineDiscountTotal),
      overallDiscount: round2(overall),
      discountTotal: round2(discountTotal),
      discountPct: subtotal > 0 ? round2((discountTotal / subtotal) * 100) : 0,
      taxTotal: round2(taxTotal),
      total: Math.round(total), // whole rupees on the quote
    },
  };
};

module.exports = { SETTINGS_KEY, DEFAULT_SETTINGS, getSettings, ensureStarterCategories, computeQuotation, qtyForArea, round2 };
