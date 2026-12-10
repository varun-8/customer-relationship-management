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

export const computeTotals = (lines, discountType = 'percent', discountValue = 0) => {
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
  return {
    lines: priced,
    subtotal: r2(subtotal),
    lineDiscountTotal: r2(lineDisc),
    overallDiscount: r2(overall),
    discountTotal: r2(discountTotal),
    discountPct: subtotal > 0 ? r2((discountTotal / subtotal) * 100) : 0,
    taxTotal: r2(taxTotal),
    total: Math.round(netSum - overall + taxTotal),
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

export const whatsappLink = (phone, text) => {
  const clean = String(phone || '').replace(/[^0-9]/g, '');
  const wa = clean.length === 10 ? `91${clean}` : clean;
  return `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;
};
