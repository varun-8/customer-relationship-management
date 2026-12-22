const SystemSetting = require('../models/SystemSetting');
const CatalogCategory = require('../models/CatalogCategory');

const SETTINGS_KEY = 'quotation_settings';

const DEFAULT_TEMPLATE = {
  layout: 'classic', // 'classic' | 'modern' | 'minimal'
  accentColor: '#111111', // monochrome black & white by default
  paperSize: 'a4', // 'a4' | 'letter'
  documentTitle: 'QUOTATION',
  documentSubtitle: '',
  headerEmail: '',
  headerWebsite: '',
  showLogo: true,
  showTagline: true,
  showAddress: true,
  showPhone: true,
  showGstin: true,
  showCustomerId: true,
  showSalesperson: true,
  showValidUntil: true,
  showPreparedForPhone: true,
  showSiteLocation: true,
  showItemCategory: true,
  showItemSize: true,
  showAreaDetails: true,
  showCoverageInfo: false,
  showDiscountCol: true,
  showTaxCol: 'auto', // 'auto' | 'always' | 'never'
  compactRows: false,
  showAmountInWords: true,
  showSavingsBadge: false,
  showPaymentDetails: false,
  bankName: '',
  accountName: '',
  accountNumber: '',
  ifscCode: '',
  upiId: '',
  showNotes: true,
  showTerms: true,
  termsHeading: 'Terms & Conditions',
  showSignatory: true,
  signatoryLabel: 'Authorized Signatory',
  signatoryName: '',
  signatorySignatureImage: '',
  showCustomerSignature: true,
  customerSignatureLabel: 'Customer Acceptance',
  showWatermarkStatus: false,
};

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
  template: DEFAULT_TEMPLATE,
};

// The four groups this showroom started with. They are only added once, on an empty catalog, and can be edited or removed.
const STARTER_CATEGORIES = [
  { name: 'Tiles', unit: 'box', areaBased: true, defaultWastagePct: 10, color: '#2563EB' },
  { name: 'Sanitary Ware', unit: 'nos', areaBased: false, defaultWastagePct: 0, color: '#0F766E' },
  { name: 'CP Fittings', unit: 'nos', areaBased: false, defaultWastagePct: 0, color: '#7C3AED' },
  { name: 'Adhesives', unit: 'bag', areaBased: false, defaultWastagePct: 0, color: '#D97706' },
];

const mergeTemplateSettings = (settings = {}) => ({
  ...DEFAULT_TEMPLATE,
  ...(settings?.template && typeof settings.template === 'object' ? settings.template : {}),
});

const TEMPLATE_BOOL_KEYS = [
  'showLogo',
  'showTagline',
  'showAddress',
  'showPhone',
  'showGstin',
  'showCustomerId',
  'showSalesperson',
  'showValidUntil',
  'showPreparedForPhone',
  'showSiteLocation',
  'showItemCategory',
  'showItemSize',
  'showAreaDetails',
  'showCoverageInfo',
  'showDiscountCol',
  'compactRows',
  'showAmountInWords',
  'showSavingsBadge',
  'showPaymentDetails',
  'showNotes',
  'showTerms',
  'showSignatory',
  'showCustomerSignature',
  'showWatermarkStatus',
];

const TEMPLATE_TEXT_LIMITS = {
  documentTitle: 40,
  documentSubtitle: 80,
  headerEmail: 100,
  headerWebsite: 120,
  bankName: 80,
  accountName: 80,
  accountNumber: 40,
  ifscCode: 25,
  upiId: 80,
  termsHeading: 60,
  signatoryLabel: 60,
  signatoryName: 80,
  customerSignatureLabel: 60,
};

const safeSignatureDataUrl = (src) => {
  const raw = String(src || '').trim();
  if (!raw) return '';
  if (raw.length > 350000) return null;
  if (!/^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=\s]+$/.test(raw)) return null;
  return raw;
};

/** Validates and merges a partial template update onto the existing saved template. */
const sanitizeTemplate = (input, current = DEFAULT_TEMPLATE) => {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { error: 'Template configuration must be an object.' };
  }
  const next = { ...DEFAULT_TEMPLATE, ...current };

  if (input.layout !== undefined) {
    if (!['classic', 'modern', 'minimal'].includes(input.layout)) {
      return { error: 'Layout must be classic, modern, or minimal.' };
    }
    next.layout = input.layout;
  }
  if (input.paperSize !== undefined) {
    if (!['a4', 'letter'].includes(input.paperSize)) {
      return { error: 'Paper size must be a4 or letter.' };
    }
    next.paperSize = input.paperSize;
  }
  if (input.showTaxCol !== undefined) {
    if (!['auto', 'always', 'never'].includes(input.showTaxCol)) {
      return { error: 'Tax column visibility must be auto, always, or never.' };
    }
    next.showTaxCol = input.showTaxCol;
  }
  if (input.accentColor !== undefined) {
    const color = String(input.accentColor || '').trim();
    if (color && !/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(color)) {
      return { error: 'Accent colour must be a valid hex code like #2563EB.' };
    }
    next.accentColor = color;
  }

  if (input.signatorySignatureImage !== undefined) {
    const cleanedSig = safeSignatureDataUrl(input.signatorySignatureImage);
    if (cleanedSig === null) {
      return { error: 'Authorized signature image must be a PNG, JPEG, or WebP image under 250 KB.' };
    }
    next.signatorySignatureImage = cleanedSig;
  }
  for (const key of TEMPLATE_BOOL_KEYS) {
    if (input[key] !== undefined) next[key] = Boolean(input[key]);
  }
  for (const [key, max] of Object.entries(TEMPLATE_TEXT_LIMITS)) {
    if (input[key] !== undefined) {
      if (typeof input[key] !== 'string' || input[key].length > max) {
        return { error: `${key} must be ${max} characters or fewer.` };
      }
      next[key] = input[key].trim();
    }
  }
  if (!next.documentTitle) next.documentTitle = DEFAULT_TEMPLATE.documentTitle;
  if (!next.termsHeading) next.termsHeading = DEFAULT_TEMPLATE.termsHeading;
  if (!next.signatoryLabel) next.signatoryLabel = DEFAULT_TEMPLATE.signatoryLabel;
  if (!next.customerSignatureLabel) next.customerSignatureLabel = DEFAULT_TEMPLATE.customerSignatureLabel;

  return { value: next };
};

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

const twoDigits = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`);
const threeDigits = (n) => {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  return [h ? `${ONES[h]} Hundred` : '', rem ? twoDigits(rem) : ''].filter(Boolean).join(' ');
};

/** Indian numbering system words for quotation totals (e.g., "Rupees Two Lakh Forty Five Thousand Only"). */
const amountInWords = (amount, sym = '₹') => {
  const n = Math.round(Math.abs(Number(amount) || 0));
  const prefix = sym === '₹' || sym === 'Rs.' || sym === 'Rs' ? 'Rupees ' : '';
  if (n === 0) return `${prefix}Zero Only`;
  if (n > 999999999) return `${prefix}${n.toLocaleString('en-IN')} Only`;

  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;

  const parts = [
    crore ? `${twoDigits(crore)} Crore` : '',
    lakh ? `${twoDigits(lakh)} Lakh` : '',
    thousand ? `${twoDigits(thousand)} Thousand` : '',
    rest ? threeDigits(rest) : '',
  ].filter(Boolean);

  return `${prefix}${parts.join(' ')} Only`;
};

const getSettings = async () => {
  const doc = await SystemSetting.findOne({ key: SETTINGS_KEY }).lean();
  const raw = doc?.value || {};
  return {
    ...DEFAULT_SETTINGS,
    ...raw,
    template: mergeTemplateSettings(raw),
  };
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
const computeQuotation = (rawLines, { discountType = 'percent', discountValue = 0, additionalCharges = [] } = {}) => {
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
      room: typeof r.room === 'string' ? r.room.trim().slice(0, 60) : '',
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

  const charges = [];
  let chargesTotal = 0;
  if (Array.isArray(additionalCharges)) {
    for (let i = 0; i < Math.min(additionalCharges.length, 30); i += 1) {
      const ch = additionalCharges[i] || {};
      const label = typeof ch.label === 'string' ? ch.label.trim().slice(0, 80) : '';
      const amount = num(ch.amount, 0);
      if (!label && amount === 0) continue;
      if (!label) return { error: `Charge ${i + 1}: enter a description.` };
      if (!Number.isFinite(amount) || amount < 0 || amount > 1e9) return { error: `Charge ${i + 1}: enter a valid amount.` };
      charges.push({ label, amount: round2(amount) });
      chargesTotal += amount;
    }
  }

  const total = netSum - overall + taxTotal + chargesTotal;

  return {
    lines,
    additionalCharges: charges,
    totals: {
      subtotal: round2(subtotal),
      lineDiscountTotal: round2(lineDiscountTotal),
      overallDiscount: round2(overall),
      discountTotal: round2(discountTotal),
      discountPct: subtotal > 0 ? round2((discountTotal / subtotal) * 100) : 0,
      taxTotal: round2(taxTotal),
      chargesTotal: round2(chargesTotal),
      total: Math.round(total), // whole rupees on the quote
    },
  };
};

module.exports = {
  SETTINGS_KEY,
  DEFAULT_TEMPLATE,
  DEFAULT_SETTINGS,
  getSettings,
  mergeTemplateSettings,
  sanitizeTemplate,
  safeSignatureDataUrl,
  amountInWords,
  ensureStarterCategories,
  computeQuotation,
  qtyForArea,
  round2,
};
