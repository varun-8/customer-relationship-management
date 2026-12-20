const { mergeTemplateSettings, amountInWords } = require('./quotation');

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = (n, sym = '₹') => `${sym}${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const dmy = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
};
const safeColor = (c) => (/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(c || '') ? c : '#2563EB');
const safeImg = (src) => {
  const raw = String(src || '').trim();
  if (/^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]+$/.test(raw)) return raw;
  if (/^\/assets\/[A-Za-z0-9._/-]+\.(png|jpe?g|webp|svg)$/.test(raw) && !raw.includes('..')) return raw;
  return '';
};

const STATUS_BADGE = {
  draft: { label: 'DRAFT', bg: '#F1F5F9', fg: '#475569' },
  sent: { label: 'SENT', bg: '#DBEAFE', fg: '#1D4ED8' },
  accepted: { label: 'ACCEPTED', bg: '#DCFCE7', fg: '#15803D' },
  declined: { label: 'DECLINED', bg: '#FEE2E2', fg: '#B91C1C' },
};

/** A branded, print-ready quotation page (used by mobile / shared link; browser can print or save as PDF). */
const renderQuotationHtml = (q, b = {}, s = {}) => {
  const tpl = mergeTemplateSettings(s);
  const sym = s.currencySymbol || '₹';
  const color = safeColor(tpl.accentColor || b.primaryColor);
  const isModern = tpl.layout === 'modern';
  const isMinimal = tpl.layout === 'minimal';
  const logo = tpl.showLogo ? safeImg(b.logoImage) : '';

  const hasLineTax = (q.lines || []).some((l) => Number(l.taxPct) > 0);
  const showTaxCol = tpl.showTaxCol === 'always' || (tpl.showTaxCol !== 'never' && (hasLineTax || (q.taxTotal || 0) > 0));
  const showTaxRow = (q.taxTotal || 0) > 0 || tpl.showTaxCol === 'always';
  const showDiscCol = Boolean(tpl.showDiscountCol);

  const contactBits = [
    tpl.showPhone && b.phone ? `Phone: ${esc(b.phone)}` : '',
    tpl.showGstin && b.gstin ? `${esc(s.taxLabel || 'GSTIN')}: ${esc(b.gstin)}` : '',
    tpl.headerEmail ? esc(tpl.headerEmail) : '',
    tpl.headerWebsite ? esc(tpl.headerWebsite) : '',
  ].filter(Boolean);

  const statusMeta = tpl.showWatermarkStatus && q.status ? (STATUS_BADGE[q.status] || STATUS_BADGE.draft) : null;
  const issuedDate = dmy(q.createdAt ? new Date(q.createdAt).toISOString() : new Date().toISOString());
  const validDate = tpl.showValidUntil && q.validUntil ? dmy(q.validUntil) : '';
  const salesperson = tpl.showSalesperson ? (q.salesperson || q.createdBy?.name || '') : '';

  const rows = (q.lines || []).map((l, i) => {
    const details = [];
    const topMeta = [
      tpl.showItemCategory && l.category ? esc(l.category) : '',
      tpl.showItemSize && l.size ? esc(l.size) : '',
    ].filter(Boolean).join(' &middot; ');
    if (topMeta) details.push(`<div class="m">${topMeta}</div>`);
    if (tpl.showAreaDetails && Number(l.area) > 0) {
      details.push(`<div class="m">${esc(l.area)} sq.ft + ${esc(l.wastagePct || 0)}% wastage</div>`);
    }
    if (tpl.showCoverageInfo && Number(l.coveragePerUnit) > 0) {
      details.push(`<div class="m">Coverage: ${esc(l.coveragePerUnit)} sq.ft / ${esc(l.unit || 'unit')}</div>`);
    }

    return `
      <tr>
        <td class="c">${i + 1}</td>
        <td><b>${esc(l.name)}</b>${details.join('')}</td>
        <td class="r">${esc(l.qty)} ${esc(l.unit)}</td>
        <td class="r">${inr(l.rate, sym)}</td>
        ${showDiscCol ? `<td class="r">${Number(l.discountPct) > 0 ? `${esc(l.discountPct)}%` : '&mdash;'}</td>` : ''}
        ${showTaxCol ? `<td class="r">${Number(l.taxPct) > 0 ? `${esc(l.taxPct)}%` : '&mdash;'}</td>` : ''}
        <td class="r"><b>${inr(l.amount, sym)}</b></td>
      </tr>`;
  }).join('');

  const paymentFields = [
    tpl.bankName ? `<div><span>Bank</span><b>${esc(tpl.bankName)}</b></div>` : '',
    tpl.accountName ? `<div><span>Account Name</span><b>${esc(tpl.accountName)}</b></div>` : '',
    tpl.accountNumber ? `<div><span>Account No.</span><b class="mono">${esc(tpl.accountNumber)}</b></div>` : '',
    tpl.ifscCode ? `<div><span>IFSC</span><b class="mono">${esc(tpl.ifscCode)}</b></div>` : '',
    tpl.upiId ? `<div><span>UPI ID</span><b class="mono">${esc(tpl.upiId)}</b></div>` : '',
  ].filter(Boolean);
  const showPaymentBox = tpl.showPaymentDetails && paymentFields.length > 0;

  const hasCustomerSig = Boolean(tpl.showCustomerSignature);
  const hasSignatory = Boolean(tpl.showSignatory);
  const showSignatures = hasCustomerSig || hasSignatory;

  const headerClass = isModern ? 'head head-modern' : isMinimal ? 'head head-minimal' : 'head head-classic';
  const thStyle = isMinimal
    ? `background:#F8FAFC;color:#0F172A;border-top:2px solid ${color};border-bottom:1.5px solid #CBD5E1`
    : `background:${color};color:#fff`;

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(tpl.documentTitle || 'Quotation')} ${esc(q.number)}</title>
<style>
@page{size:${tpl.paperSize === 'letter' ? 'letter' : 'A4'};margin:12mm}
*{box-sizing:border-box}
body{margin:0;background:#F1F5F9;font:13.5px/1.5 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0F172A;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.bar{position:sticky;top:0;z-index:20;background:#0F172A;color:#fff;padding:10px 16px;display:flex;justify-content:space-between;align-items:center;font-size:13px}
.bar button{background:${color};color:#fff;border:0;border-radius:8px;padding:8px 14px;font-weight:700;cursor:pointer}
.page{max-width:840px;margin:16px auto;background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 12px 42px -20px rgba(15,23,42,.35)}
.top-strip{height:6px;background:${color}}
.head{display:flex;justify-content:space-between;gap:20px;align-items:flex-start}
.head-classic{padding:24px 32px 18px;border-bottom:1px solid #E2E8F0}
.head-minimal{padding:24px 32px 18px;border-bottom:2px solid ${color}}
.head-modern{padding:24px 32px;background:${color};color:#fff}
.brand{display:flex;gap:14px;align-items:flex-start;min-width:0;flex:1}
.brand-logo{width:58px;height:58px;border-radius:10px;background:#fff;border:1px solid #E2E8F0;padding:4px;display:flex;align-items:center;justify-content:center;flex:none}
.brand-logo img{max-width:100%;max-height:100%;object-fit:contain}
.brand h1{margin:0;font-size:20px;line-height:1.25;letter-spacing:-.015em}
.brand p{margin:3px 0 0;color:#64748B;font-size:12.5px}
.head-modern .brand p{color:rgba(255,255,255,.88)}
.qt{text-align:right;flex:none}
.qt h2{margin:0;color:${color};font-size:22px;letter-spacing:.05em;line-height:1.15}
.head-modern .qt h2,.head-modern .qt p{color:#fff}
.qt .sub{margin:2px 0 0;font-size:12px;color:#64748B}
.head-modern .qt .sub{color:rgba(255,255,255,.85)}
.status-pill{display:inline-block;margin-top:6px;padding:3px 10px;border-radius:999px;font-size:10.5px;font-weight:800;letter-spacing:.06em}
.in{padding:20px 32px 28px}
.cols{display:grid;grid-template-columns:1.25fr 1fr;gap:14px;margin-bottom:18px}
.box{border:1px solid #E2E8F0;border-radius:11px;padding:12px 14px;background:#F8FAFC}
.box-accent{border-left:3px solid ${color}}
.box h4{margin:0 0 6px;font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#94A3B8}
.box .name{font-size:15px;font-weight:800;color:#0F172A;margin-bottom:2px}
.box p{margin:2px 0;color:#475569;font-size:12.5px}
.kv{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;font-size:12.5px}
.kv span{color:#64748B}
.kv b{text-align:right;color:#0F172A;font-variant-numeric:tabular-nums}
table{width:100%;border-collapse:collapse}
th{${thStyle};text-align:left;padding:${tpl.compactRows ? '7px 8px' : '10px'};font-size:11px;letter-spacing:.05em;text-transform:uppercase;white-space:nowrap}
td{padding:${tpl.compactRows ? '7px 8px' : '10px'};border-bottom:1px solid #E2E8F0;vertical-align:top;font-variant-numeric:tabular-nums}
tbody tr:nth-child(even){background:#FAFBFC}
.r{text-align:right;white-space:nowrap}.c{text-align:center;color:#64748B;width:34px}th.r{text-align:right}th.c{text-align:center}
.m{color:#64748B;font-size:11.5px;margin-top:2px}
.summary-grid{display:grid;grid-template-columns:1.15fr 1fr;gap:18px;margin-top:18px;align-items:start}
.left-stack{display:flex;flex-direction:column;gap:10px}
.words-box{padding:10px 12px;border-radius:10px;background:#F8FAFC;border:1px solid #E2E8F0;font-size:12px;color:#334155}
.words-box span{display:block;font-size:10px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:#94A3B8;margin-bottom:2px}
.save-pill{padding:8px 12px;border-radius:9px;background:#ECFDF5;border:1px solid #A7F3D0;color:#047857;font-size:12px;font-weight:700}
.pay-box{padding:11px 13px;border-radius:10px;background:#F8FAFC;border:1px solid #E2E8F0}
.pay-box h4{margin:0 0 6px;font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#64748B}
.pay-grid{display:grid;gap:3px;font-size:12px}
.pay-grid > div{display:flex;justify-content:space-between;gap:10px}
.pay-grid span{color:#64748B}.pay-grid b{color:#0F172A}.mono{font-family:ui-monospace,SFMono-Regular,Consolas,monospace}
.tot{border:1px solid #E2E8F0;border-radius:11px;padding:12px 14px;background:#fff}
.tot div{display:flex;justify-content:space-between;padding:4px 0;color:#475569;font-size:13px;font-variant-numeric:tabular-nums}
.tot .g{border-top:2px solid ${color};margin-top:6px;padding-top:10px;color:#0F172A;font-size:17px;font-weight:800}
.tot .g span:last-child{color:${color}}
.sec{margin-top:18px}.sec h4{margin:0 0 5px;font-size:10.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#94A3B8}.sec p{margin:0;white-space:pre-line;color:#334155;font-size:12.5px;line-height:1.55}
.sigs{display:grid;grid-template-columns:${hasCustomerSig && hasSignatory ? '1fr 1fr' : '1fr'};gap:24px;margin-top:28px}
.sig-box{padding-top:34px;border-top:1px dashed #CBD5E1;font-size:12px;color:#475569}
.sig-box b{display:block;color:#0F172A;font-size:12.5px}
.sig-right{text-align:right}
.foot{margin-top:22px;padding-top:12px;border-top:1px solid #E2E8F0;display:flex;justify-content:space-between;gap:12px;color:#64748B;font-size:12px}
@media print{body{background:#fff}.page{box-shadow:none;margin:0;border-radius:0;max-width:none}.bar{display:none}}
@media (max-width:600px){.head-classic,.head-modern,.head-minimal,.in{padding:16px}.head{flex-direction:column}.qt{text-align:left}.cols,.summary-grid,.sigs{grid-template-columns:1fr}.sig-right{text-align:left}table{font-size:12px}}
</style></head><body>
<div class="bar"><span>${esc(q.number)}</span><button onclick="window.print()">Save as PDF / Print</button></div>
<div class="page">
  ${!isModern && !isMinimal ? '<div class="top-strip"></div>' : ''}
  <div class="${headerClass}">
    <div class="brand">
      ${logo ? `<div class="brand-logo"><img src="${logo}" alt=""></div>` : ''}
      <div>
        <h1>${esc(b.appName || 'Quotation')}</h1>
        ${tpl.showTagline && b.tagline ? `<p>${esc(b.tagline)}</p>` : ''}
        ${tpl.showAddress && b.address ? `<p>${esc(b.address)}</p>` : ''}
        ${contactBits.length ? `<p>${contactBits.join(' &nbsp;&middot;&nbsp; ')}</p>` : ''}
      </div>
    </div>
    <div class="qt">
      <h2>${esc(tpl.documentTitle || 'QUOTATION')}</h2>
      ${tpl.documentSubtitle ? `<div class="sub">${esc(tpl.documentSubtitle)}</div>` : ''}
      ${statusMeta ? `<span class="status-pill" style="background:${isModern ? 'rgba(255,255,255,.2)' : statusMeta.bg};color:${isModern ? '#fff' : statusMeta.fg}">${statusMeta.label}</span>` : ''}
    </div>
  </div>
  <div class="in">
    <div class="cols">
      <div class="box box-accent">
        <h4>Prepared For</h4>
        <div class="name">${esc(q.customerName)}</div>
        ${tpl.showCustomerId && q.customerId ? `<p>Customer ID: <b>${esc(q.customerId)}</b></p>` : ''}
        ${tpl.showPreparedForPhone && q.phone ? `<p>Phone: ${esc(q.phone)}</p>` : ''}
        ${tpl.showSiteLocation && q.siteLocation ? `<p>Site: ${esc(q.siteLocation)}</p>` : ''}
      </div>
      <div class="box">
        <h4>Quotation Details</h4>
        <div class="kv">
          <span>Quotation No.</span><b>${esc(q.number)}</b>
          ${issuedDate ? `<span>Issue Date</span><b>${esc(issuedDate)}</b>` : ''}
          ${validDate ? `<span>Valid Until</span><b>${esc(validDate)}</b>` : ''}
          ${salesperson ? `<span>Prepared By</span><b>${esc(salesperson)}</b>` : ''}
          <span>Items</span><b>${(q.lines || []).length}</b>
        </div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th class="c">#</th>
          <th>Item &amp; Specifications</th>
          <th class="r">Qty</th>
          <th class="r">Rate</th>
          ${showDiscCol ? '<th class="r">Disc.</th>' : ''}
          ${showTaxCol ? `<th class="r">${esc(s.taxLabel || 'Tax')}</th>` : ''}
          <th class="r">Amount</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>

    <div class="summary-grid">
      <div class="left-stack">
        ${tpl.showAmountInWords ? `<div class="words-box"><span>Amount in Words</span><b>${esc(amountInWords(q.total, sym))}</b></div>` : ''}
        ${tpl.showSavingsBadge && Number(q.discountTotal) > 0 ? `<div class="save-pill">Customer saves ${inr(q.discountTotal, sym)} (${esc(q.discountPct)}%) on this quotation</div>` : ''}
        ${showPaymentBox ? `<div class="pay-box"><h4>Payment &amp; Bank Details</h4><div class="pay-grid">${paymentFields.join('')}</div></div>` : ''}
      </div>
      <div class="tot">
        <div><span>Subtotal</span><span>${inr(q.subtotal, sym)}</span></div>
        ${Number(q.lineDiscountTotal) > 0 ? `<div><span>Item Discounts</span><span>-${inr(q.lineDiscountTotal, sym)}</span></div>` : ''}
        ${Number(q.overallDiscount) > 0 ? `<div><span>Extra Discount</span><span>-${inr(q.overallDiscount, sym)}</span></div>` : ''}
        ${Number(q.lineDiscountTotal) === 0 && Number(q.overallDiscount) === 0 && Number(q.discountTotal) > 0 ? `<div><span>Discount</span><span>-${inr(q.discountTotal, sym)}</span></div>` : ''}
        ${showTaxRow ? `<div><span>${esc(s.taxLabel || 'Tax')}</span><span>${inr(q.taxTotal, sym)}</span></div>` : ''}
        <div class="g"><span>Grand Total</span><span>${inr(q.total, sym)}</span></div>
      </div>
    </div>

    ${tpl.showNotes && q.notes ? `<div class="sec"><h4>Notes</h4><p>${esc(q.notes)}</p></div>` : ''}
    ${tpl.showTerms && q.terms ? `<div class="sec"><h4>${esc(tpl.termsHeading || 'Terms & Conditions')}</h4><p>${esc(q.terms)}</p></div>` : ''}

    ${showSignatures ? `
      <div class="sigs">
        ${hasCustomerSig ? `<div class="sig-box"><b>${esc(tpl.customerSignatureLabel || 'Customer Acceptance')}</b><span>Signature &amp; Date</span></div>` : ''}
        ${hasSignatory ? `<div class="sig-box sig-right">${tpl.signatoryName ? `<b>${esc(tpl.signatoryName)}</b>` : `<b>For ${esc(b.appName || 'Showroom')}</b>`}<span>${esc(tpl.signatoryLabel || 'Authorized Signatory')}</span></div>` : ''}
      </div>
    ` : ''}

    <div class="foot">
      <span>${esc(s.footerNote || '')}</span>
      <span>${esc(q.number)}</span>
    </div>
  </div>
</div></body></html>`;
};

module.exports = { renderQuotationHtml };
