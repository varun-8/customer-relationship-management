const { amountInWords, mergeTemplateSettings } = require('./quotation');

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));

const dmy = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
};

const inr = (n, sym) => `${esc(sym)}${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

/**
 * Clean, print-ready, strictly black-and-white HTML quotation page with company logo.
 * No e-sign modals, no public signature JS, no unwanted color clutter.
 */
const renderQuotationHtml = (q, branding = {}, settings = {}) => {
  const tpl = mergeTemplateSettings(settings);
  const sym = settings.currencySymbol || '₹';
  const b = branding || {};
  const s = settings || {};
  const docTitle = String(q.documentTitle || tpl.documentTitle || 'QUOTATION').toUpperCase();
  const isMinimal = tpl.layout === 'minimal';
  const companyName = b.appName || 'Vasantham Tiles & Sanitary Wares';

  const hasLineTax = (q.lines || []).some((l) => Number(l.taxPct) > 0);
  const showTaxCol = tpl.showTaxCol === 'always' || (tpl.showTaxCol !== 'never' && (hasLineTax || (q.taxTotal || 0) > 0));
  const showDiscCol = Boolean(tpl.showDiscountCol) && (q.lines || []).some((l) => Number(l.discountPct) > 0);

  const logo = tpl.showLogo !== false && typeof b.logoImage === 'string' && /^data:image\/(png|jpe?g|webp)/i.test(b.logoImage)
    ? b.logoImage
    : '';

  const contactParts = [
    tpl.showPhone && b.phone ? `Tel: ${esc(b.phone)}` : '',
    tpl.showGstin && b.gstin ? `${esc(s.taxLabel || 'GSTIN')}: ${esc(b.gstin)}` : '',
    tpl.headerEmail ? esc(tpl.headerEmail) : '',
    tpl.headerWebsite ? esc(tpl.headerWebsite) : '',
  ].filter(Boolean);

  const issuedDate = dmy(q.createdAt ? new Date(q.createdAt).toISOString() : new Date().toISOString());
  const validDate = tpl.showValidUntil && q.validUntil ? dmy(q.validUntil) : '';
  const salesperson = tpl.showSalesperson ? (q.salesperson || q.createdBy?.name || '') : '';

  const buildLineRow = (l, i) => {
    const subParts = [];
    if (tpl.showItemCategory && l.category) subParts.push(esc(l.category));
    if (tpl.showItemSize && l.size) subParts.push(esc(l.size));
    if (tpl.showAreaDetails && Number(l.area) > 0) subParts.push(`${esc(l.area)} sq.ft + ${esc(l.wastagePct || 0)}% wastage`);
    if (tpl.showCoverageInfo && Number(l.coveragePerUnit) > 0) subParts.push(`Coverage: ${esc(l.coveragePerUnit)} sq.ft / ${esc(l.unit || 'unit')}`);

    return `
      <tr>
        <td class="c">${i + 1}</td>
        <td>
          <strong>${esc(l.name)}</strong>
          ${subParts.length ? `<div class="sub">${subParts.join(' &middot; ')}</div>` : ''}
        </td>
        <td class="r">${esc(l.qty)} ${esc(l.unit)}</td>
        <td class="r">${inr(l.rate, sym)}</td>
        ${showDiscCol ? `<td class="r">${Number(l.discountPct) > 0 ? `${esc(l.discountPct)}%` : '&mdash;'}</td>` : ''}
        ${showTaxCol ? `<td class="r">${Number(l.taxPct) > 0 ? `${esc(l.taxPct)}%` : '&mdash;'}</td>` : ''}
        <td class="r"><strong>${inr(l.amount, sym)}</strong></td>
      </tr>`;
  };

  const hasRooms = (q.lines || []).some((l) => String(l.room || '').trim());
  const colSpan = 5 + (showDiscCol ? 1 : 0) + (showTaxCol ? 1 : 0);
  let rows = '';
  if (hasRooms) {
    const groups = new Map();
    (q.lines || []).forEach((l) => {
      const key = String(l.room || '').trim() || 'General Items';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(l);
    });
    let idx = 0;
    for (const [roomName, items] of groups.entries()) {
      const roomSum = items.reduce((sum, x) => sum + Number(x.amount || 0), 0);
      rows += `<tr class="room-row"><td colspan="${colSpan}">${esc(roomName)} <span>Subtotal: ${inr(roomSum, sym)}</span></td></tr>`;
      rows += items.map((l) => buildLineRow(l, idx++)).join('');
    }
  } else {
    rows = (q.lines || []).map((l, i) => buildLineRow(l, i)).join('');
  }

  const totalRows = [['Subtotal', inr(q.subtotal, sym)]];
  if (Number(q.lineDiscountTotal) > 0) totalRows.push(['Item Discounts', `- ${inr(q.lineDiscountTotal, sym)}`]);
  if (Number(q.overallDiscount) > 0) totalRows.push(['Additional Discount', `- ${inr(q.overallDiscount, sym)}`]);
  if (Number(q.lineDiscountTotal) === 0 && Number(q.overallDiscount) === 0 && Number(q.discountTotal) > 0) {
    totalRows.push(['Discount', `- ${inr(q.discountTotal, sym)}`]);
  }
  if ((q.taxTotal || 0) > 0 || tpl.showTaxCol === 'always') {
    totalRows.push([esc(s.taxLabel || 'GST'), inr(q.taxTotal, sym)]);
  }
  (q.additionalCharges || []).forEach((ch) => {
    if (ch?.label && Number(ch.amount) > 0) {
      totalRows.push([esc(ch.label), inr(ch.amount, sym)]);
    }
  });

  const paymentItems = tpl.showPaymentDetails
    ? [
        tpl.bankName ? `<div><strong>Bank:</strong> ${esc(tpl.bankName)}</div>` : '',
        tpl.accountName ? `<div><strong>A/C Name:</strong> ${esc(tpl.accountName)}</div>` : '',
        tpl.accountNumber ? `<div><strong>A/C No.:</strong> ${esc(tpl.accountNumber)}</div>` : '',
        tpl.ifscCode ? `<div><strong>IFSC:</strong> ${esc(tpl.ifscCode)}</div>` : '',
        tpl.upiId ? `<div><strong>UPI:</strong> ${esc(tpl.upiId)}</div>` : '',
      ].filter(Boolean).join('')
    : '';

  const hasOrderConf = Boolean(q.orderConfirmation?.confirmedAt);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(q.number)} - ${esc(companyName)}</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111;line-height:1.45}
  .toolbar{position:sticky;top:0;z-index:10;background:#fff;border-bottom:1px solid #d1d5db;padding:10px 20px;display:flex;justify-content:space-between;align-items:center;font-size:13px}
  .toolbar button{background:#111;color:#fff;border:0;border-radius:6px;padding:8px 16px;font-weight:700;font-size:13px;cursor:pointer}
  .page{max-width:820px;margin:24px auto;background:#fff;border:1px solid #d1d5db;${isMinimal ? '' : 'border-top:5px solid #111;'}padding:40px 44px;box-shadow:0 8px 24px rgba(0,0,0,.06)}
  .head{display:flex;justify-content:space-between;align-items:flex-start;gap:24px;padding-bottom:18px;border-bottom:2px solid #111}
  .brand{display:flex;gap:14px;align-items:flex-start}
  .logo-box{width:64px;height:64px;border:1px solid #e5e7eb;border-radius:6px;padding:4px;background:#fff;display:flex;align-items:center;justify-content:center;flex-shrink:0}
  .logo-box img{max-width:100%;max-height:100%;object-fit:contain}
  .brand h1{margin:0;font-size:20px;letter-spacing:-.01em;color:#111}
  .brand .meta{margin-top:4px;font-size:12px;color:#374151;line-height:1.5}
  .doc-title{text-align:right;flex-shrink:0}
  .doc-title h2{margin:0;font-size:26px;letter-spacing:.06em;color:#111}
  .doc-title .sub{font-size:12px;color:#6b7280;margin-top:2px}
  .doc-title .num{font-size:13px;font-weight:700;margin-top:6px;color:#111}
  .info-grid{display:grid;grid-template-columns:1.25fr 1fr;gap:18px;margin:22px 0}
  .box{border:1px solid #d1d5db;padding:12px 15px;background:#fff}
  .box.left{border-left:3px solid #111}
  .box.right{background:#f9fafb}
  .lbl{font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#6b7280;margin-bottom:6px}
  .cust-name{font-size:15px;font-weight:700;color:#111;margin-bottom:3px}
  .box div{font-size:12.5px;color:#374151}
  .kv{display:flex;justify-content:space-between;gap:12px;font-size:12.5px;padding:2px 0}
  .kv span{color:#6b7280}
  .kv strong{color:#111}
  table{width:100%;border-collapse:collapse;margin:10px 0 22px}
  th{padding:10px 10px;font-size:11px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;text-align:left;${isMinimal ? 'background:#fff;color:#111;border-top:2px solid #111;border-bottom:2px solid #111;' : 'background:#111;color:#fff;'}}
  td{padding:${tpl.compactRows ? '7px 10px' : '10px 10px'};border-bottom:1px solid #e5e7eb;font-size:12.5px;vertical-align:top;color:#111}
  tbody tr:nth-child(even) td{background:#f9fafb}
  tr.room-row td{background:#f3f4f6 !important;font-weight:700;font-size:11.5px;text-transform:uppercase;letter-spacing:.05em;color:#111;border-top:1px solid #d1d5db;border-bottom:1px solid #d1d5db}
  tr.room-row td span{float:right;font-weight:600;color:#374151;text-transform:none;letter-spacing:0}
  td .sub{font-size:11px;color:#6b7280;margin-top:2px}
  .c{text-align:center;width:36px}
  .r{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
  .summary{display:grid;grid-template-columns:1.25fr 1fr;gap:20px;align-items:start;margin-top:6px}
  .words{border:1px solid #d1d5db;background:#f9fafb;padding:10px 14px;font-size:12.5px;margin-bottom:12px}
  .pay{border:1px solid #d1d5db;padding:10px 14px;font-size:12px;color:#374151}
  .totals{border:1px solid #d1d5db;padding:12px 16px;background:#fff}
  .trow{display:flex;justify-content:space-between;font-size:12.5px;color:#374151;padding:4px 0;font-variant-numeric:tabular-nums}
  .grand{display:flex;justify-content:space-between;font-size:16px;font-weight:800;color:#111;border-top:2px solid #111;border-bottom:2px solid #111;padding:8px 0;margin-top:8px;font-variant-numeric:tabular-nums}
  .section{margin-top:22px}
  .section h4{margin:0 0 6px;font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#6b7280;border-bottom:1px solid #e5e7eb;padding-bottom:4px}
  .section p{margin:0;font-size:12.5px;color:#374151;white-space:pre-line}
  .sigs{display:flex;justify-content:space-between;gap:40px;margin-top:56px}
  .sig{width:220px;border-top:1px solid #111;padding-top:6px;font-size:12px}
  .sig.right{text-align:right}
  .sig strong{display:block;color:#111}
  .sig span{font-size:11px;color:#6b7280}
  .foot{display:flex;justify-content:space-between;border-top:1px solid #d1d5db;margin-top:34px;padding-top:10px;font-size:11px;color:#6b7280}
  @media print{
    body{background:#fff}
    .toolbar{display:none}
    .page{border:0;box-shadow:none;margin:0;padding:16px 20px;max-width:none}
  }
</style>
</head>
<body>
<div class="toolbar">
  <span><strong>${esc(q.number)}</strong> &middot; ${esc(q.customerName)}</span>
  <button type="button" onclick="window.print()">Print / Save PDF</button>
</div>
<div class="page">
  <header class="head">
    <div class="brand">
      ${logo ? `<div class="logo-box"><img src="${esc(logo)}" alt="${esc(companyName)} logo"></div>` : ''}
      <div>
        <h1>${esc(companyName)}</h1>
        <div class="meta">
          ${tpl.showTagline && b.tagline ? `<div>${esc(b.tagline)}</div>` : ''}
          ${tpl.showAddress && b.address ? `<div>${esc(b.address)}</div>` : ''}
          ${contactParts.length ? `<div>${contactParts.join(' &nbsp;|&nbsp; ')}</div>` : ''}
        </div>
      </div>
    </div>
    <div class="doc-title">
      <h2>${esc(docTitle)}</h2>
      ${tpl.documentSubtitle ? `<div class="sub">${esc(tpl.documentSubtitle)}</div>` : ''}
      <div class="num">${esc(q.number)}</div>
    </div>
  </header>

  <section class="info-grid">
    <div class="box left">
      <div class="lbl">Quotation For</div>
      <div class="cust-name">${esc(q.customerName)}</div>
      ${tpl.showCustomerId && q.customerId ? `<div>Customer ID: ${esc(q.customerId)}</div>` : ''}
      ${tpl.showPreparedForPhone && q.phone ? `<div>Phone: ${esc(q.phone)}</div>` : ''}
      ${tpl.showSiteLocation && q.siteLocation ? `<div>Site: ${esc(q.siteLocation)}</div>` : ''}
    </div>
    <div class="box right">
      <div class="lbl">Document Details</div>
      <div class="kv"><span>Quotation No.</span><strong>${esc(q.number)}</strong></div>
      ${issuedDate ? `<div class="kv"><span>Issue Date</span><strong>${esc(issuedDate)}</strong></div>` : ''}
      ${validDate ? `<div class="kv"><span>Valid Until</span><strong>${esc(validDate)}</strong></div>` : ''}
      ${salesperson ? `<div class="kv"><span>Prepared By</span><strong>${esc(salesperson)}</strong></div>` : ''}
    </div>
  </section>

  <table>
    <thead>
      <tr>
        <th class="c">#</th>
        <th>Description</th>
        <th class="r">Qty</th>
        <th class="r">Rate</th>
        ${showDiscCol ? '<th class="r">Disc.</th>' : ''}
        ${showTaxCol ? `<th class="r">${esc(s.taxLabel || 'Tax')}</th>` : ''}
        <th class="r">Amount</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>

  <section class="summary">
    <div>
      ${tpl.showAmountInWords ? `<div class="words"><div class="lbl">Amount in Words</div><strong>${esc(amountInWords(q.total, sym))}</strong></div>` : ''}
      ${paymentItems ? `<div class="pay"><div class="lbl">Bank / Payment Details</div>${paymentItems}</div>` : ''}
    </div>
    <div class="totals">
      ${totalRows.map(([k, v]) => `<div class="trow"><span>${k}</span><span>${v}</span></div>`).join('')}
      <div class="grand"><span>Grand Total</span><span>${inr(q.total, sym)}</span></div>
      ${hasOrderConf ? `
        <div class="trow" style="margin-top:8px"><span><strong>Advance Paid</strong></span><strong>${inr(q.orderConfirmation.advancePaid, sym)}</strong></div>
        <div class="trow"><span><strong>Balance Due</strong></span><strong>${inr(q.orderConfirmation.balanceDue, sym)}</strong></div>
      ` : ''}
    </div>
  </section>

  ${tpl.showNotes && q.notes ? `<section class="section"><h4>Notes</h4><p>${esc(q.notes)}</p></section>` : ''}
  ${tpl.showTerms && q.terms ? `<section class="section"><h4>${esc(tpl.termsHeading || 'Terms & Conditions')}</h4><p>${esc(q.terms)}</p></section>` : ''}

  ${(tpl.showCustomerSignature || tpl.showSignatory) ? `
  <section class="sigs">
    ${tpl.showCustomerSignature ? `<div class="sig"><strong>${esc(tpl.customerSignatureLabel || 'Customer Acceptance')}</strong><span>Signature &amp; Date</span></div>` : '<div></div>'}
    ${tpl.showSignatory ? `<div class="sig right"><strong>${esc(tpl.signatoryName || `For ${companyName}`)}</strong><span>${esc(tpl.signatoryLabel || 'Authorized Signatory')}</span></div>` : '<div></div>'}
  </section>` : ''}

  <footer class="foot">
    <span>${esc(s.footerNote || '')}</span>
    <span>${esc(q.number)}</span>
  </footer>
</div>
</body>
</html>`;
};

module.exports = { renderQuotationHtml };
