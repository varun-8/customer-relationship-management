// Live preview of the same money maths the server uses (the server's answer is the one that is stored).
const num = (v, f = 0) => { const n = Number(v); return Number.isFinite(n) ? n : f; };
const pct = (v) => Math.min(Math.max(num(v), 0), 100);
const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export const qtyForArea = (area, wastagePct, coverage) => {
  const needed = num(area) * (1 + pct(wastagePct) / 100);
  if (coverage > 0) return Math.ceil(needed / coverage - 1e-9);
  return Math.ceil(needed - 1e-9);
};

export const lineQty = (l) => (num(l.area) > 0 ? qtyForArea(l.area, l.wastagePct, num(l.coveragePerUnit)) : num(l.qty));

export const computeTotals = (lines, discountType = 'percent', discountValue = 0, additionalCharges = []) => {
  let subtotal = 0, lineDisc = 0, netSum = 0, taxSum = 0;
  const priced = lines.map((l) => {
    const qty = lineQty(l);
    const gross = qty * num(l.rate);
    const disc = gross * (pct(l.discountPct) / 100);
    const net = gross - disc;
    subtotal += gross; lineDisc += disc; netSum += net; taxSum += net * (pct(l.taxPct) / 100);
    return { ...l, qtyResolved: qty, amount: r2(net) };
  });
  const dv = Math.max(num(discountValue), 0);
  const overall = discountType === 'amount' ? Math.min(dv, netSum) : netSum * (Math.min(dv, 100) / 100);
  const taxTotal = netSum > 0 ? taxSum * ((netSum - overall) / netSum) : 0;
  const discountTotal = lineDisc + overall;
  const chargesTotal = (Array.isArray(additionalCharges) ? additionalCharges : []).reduce(
    (sum, c) => sum + Math.max(num(c?.amount), 0),
    0
  );
  return {
    lines: priced,
    subtotal: r2(subtotal),
    lineDiscountTotal: r2(lineDisc),
    overallDiscount: r2(overall),
    discountTotal: r2(discountTotal),
    discountPct: subtotal > 0 ? r2((discountTotal / subtotal) * 100) : 0,
    taxTotal: r2(taxTotal),
    chargesTotal: r2(chargesTotal),
    total: Math.round(netSum - overall + taxTotal + chargesTotal),
  };
};

export const inr = (n, sym = '₹') => `${sym}${Math.round(num(n)).toLocaleString('en-IN')}`;
export const dmy = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };

/** WhatsApp text for a quotation (WhatsApp links cannot attach a file, so the PDF is downloaded to attach). */
export const quotationMessage = (q, { appName = '', phone = '', sym = '₹' } = {}) => {
  const lines = (q.lines || []).map((l, i) => `${i + 1}. ${l.name}${l.size ? ` (${l.size})` : ''} - ${l.qty} ${l.unit} x ${inr(l.rate, sym)} = ${inr(l.amount, sym)}`);
  return [
    `Hello ${q.customerName},`,
    `Here is your quotation *${q.number}* from *${appName}*:`,
    '',
    ...lines,
    '',
    q.discountTotal > 0 ? `Discount: -${inr(q.discountTotal, sym)}` : null,
    q.taxTotal > 0 ? `Tax: ${inr(q.taxTotal, sym)}` : null,
    `*Total: ${inr(q.total, sym)}*`,
    q.validUntil ? `Valid until ${dmy(q.validUntil)}` : null,
    '',
    phone ? `For any questions call ${phone}.` : null,
  ].filter((x) => x !== null).join('\n');
};

export const DEFAULT_TEMPLATE = {
  layout: 'classic',
  accentColor: '#111111',
  paperSize: 'a4',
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
  showTaxCol: 'auto',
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
  showWatermarkStatus: true,
};

export const mergeTemplate = (settings = {}) => ({
  ...DEFAULT_TEMPLATE,
  ...(settings?.template && typeof settings.template === 'object' ? settings.template : {}),
});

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

export const amountInWords = (amount, sym = '₹') => {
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

export const whatsappLink = (phone, text) => {
  const clean = String(phone || '').replace(/[^0-9]/g, '');
  const wa = clean.length === 10 ? `91${clean}` : clean;
  return `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;
};
