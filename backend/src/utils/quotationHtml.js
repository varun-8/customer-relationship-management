const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = (n, sym = '₹') => `${sym}${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const dmy = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const safeColor = (c) => (/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(c || '') ? c : '#2563EB');
const safeImg = (src) => (/^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(src || '') ? src : '');

/** A branded, print-ready quotation page (the browser can print it or save it as a PDF). */
const renderQuotationHtml = (q, b, s) => {
  const sym = s.currencySymbol || '₹';
  const color = safeColor(b.primaryColor);
  const logo = safeImg(b.logoImage);
  const showTax = (q.taxTotal || 0) > 0 || (q.lines || []).some((l) => l.taxPct > 0);
  const rows = (q.lines || []).map((l, i) => `
    <tr>
      <td class="c">${i + 1}</td>
      <td><b>${esc(l.name)}</b>${l.category ? `<div class="m">${esc(l.category)}${l.size ? ` · ${esc(l.size)}` : ''}</div>` : (l.size ? `<div class="m">${esc(l.size)}</div>` : '')}${l.area > 0 ? `<div class="m">${esc(l.area)} area + ${esc(l.wastagePct)}% wastage</div>` : ''}</td>
      <td class="r">${esc(l.qty)} ${esc(l.unit)}</td>
      <td class="r">${inr(l.rate, sym)}</td>
      ${l.discountPct > 0 ? `<td class="r">${esc(l.discountPct)}%</td>` : '<td class="r">-</td>'}
      <td class="r"><b>${inr(l.amount, sym)}</b></td>
    </tr>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Quotation ${esc(q.number)}</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#F1F5F9;font:14px/1.5 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0F172A}
.page{max-width:820px;margin:16px auto;background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 10px 40px -20px rgba(15,23,42,.35)}
.top{height:8px;background:${color}}.in{padding:28px 32px}
.head{display:flex;justify-content:space-between;gap:20px;align-items:flex-start}
.brand{display:flex;gap:14px;align-items:center}.brand img{width:56px;height:56px;object-fit:contain;border-radius:10px}
.brand h1{margin:0;font-size:20px;letter-spacing:-.01em}.brand p{margin:2px 0 0;color:#64748B;font-size:12.5px}
.qt{text-align:right}.qt h2{margin:0;color:${color};font-size:22px;letter-spacing:.04em}.qt p{margin:2px 0;color:#475569;font-size:12.5px}
.cols{display:flex;gap:16px;margin:22px 0}.box{flex:1;border:1px solid #E2E8F0;border-radius:12px;padding:12px 14px;background:#F8FAFC}
.box h4{margin:0 0 6px;font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:#94A3B8}.box b{font-size:15px}.box p{margin:2px 0;color:#475569;font-size:13px}
table{width:100%;border-collapse:collapse}th{background:${color};color:#fff;text-align:left;padding:9px 10px;font-size:11.5px;letter-spacing:.04em;text-transform:uppercase}
td{padding:10px;border-bottom:1px solid #E2E8F0;vertical-align:top}.r{text-align:right}.c{text-align:center;color:#64748B}th.r{text-align:right}th.c{text-align:center}
.m{color:#64748B;font-size:12px}.tot{margin:16px 0 0 auto;width:320px}.tot div{display:flex;justify-content:space-between;padding:5px 0;color:#475569}
.tot .g{border-top:2px solid ${color};margin-top:6px;padding-top:10px;color:#0F172A;font-size:18px;font-weight:800}.tot .g span:last-child{color:${color}}
.sec{margin-top:22px}.sec h4{margin:0 0 6px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#94A3B8}.sec p{margin:0;white-space:pre-line;color:#334155;font-size:13px}
.foot{margin-top:26px;padding-top:14px;border-top:1px solid #E2E8F0;text-align:center;color:#64748B;font-size:12.5px}
.bar{position:sticky;top:0;background:#0F172A;color:#fff;padding:10px 16px;display:flex;justify-content:space-between;align-items:center;font-size:13px}
.bar button{background:${color};color:#fff;border:0;border-radius:8px;padding:8px 14px;font-weight:700;cursor:pointer}
@media print{body{background:#fff}.page{box-shadow:none;margin:0;border-radius:0}.bar{display:none}}
@media (max-width:560px){.in{padding:18px}.head,.cols{flex-direction:column}.qt{text-align:left}.tot{width:100%}table{font-size:12.5px}}
</style></head><body>
<div class="bar"><span>${esc(q.number)}</span><button onclick="window.print()">Save as PDF / Print</button></div>
<div class="page"><div class="top"></div><div class="in">
<div class="head"><div class="brand">${logo ? `<img src="${logo}" alt="">` : ''}<div><h1>${esc(b.appName || 'Quotation')}</h1><p>${esc(b.tagline || '')}</p>${b.address ? `<p>${esc(b.address)}</p>` : ''}<p>${[b.phone && `Phone: ${esc(b.phone)}`, b.gstin && `${esc(s.taxLabel || 'GSTIN')}: ${esc(b.gstin)}`].filter(Boolean).join(' &nbsp;·&nbsp; ')}</p></div></div>
<div class="qt"><h2>QUOTATION</h2><p><b>${esc(q.number)}</b></p><p>Date: ${esc(dmy(q.createdAt ? new Date(q.createdAt).toISOString() : ''))}</p>${q.validUntil ? `<p>Valid until: ${esc(dmy(q.validUntil))}</p>` : ''}</div></div>
<div class="cols"><div class="box"><h4>Prepared for</h4><b>${esc(q.customerName)}</b>${q.phone ? `<p>${esc(q.phone)}</p>` : ''}${q.siteLocation ? `<p>${esc(q.siteLocation)}</p>` : ''}</div>
<div class="box"><h4>Prepared by</h4><b>${esc(q.salesperson || q.createdBy?.name || '')}</b>${b.phone ? `<p>${esc(b.phone)}</p>` : ''}</div></div>
<table><thead><tr><th class="c">#</th><th>Item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Disc.</th><th class="r">Amount</th></tr></thead><tbody>${rows}</tbody></table>
<div class="tot"><div><span>Subtotal</span><span>${inr(q.subtotal, sym)}</span></div>
${q.discountTotal > 0 ? `<div><span>Discount</span><span>-${inr(q.discountTotal, sym)}</span></div>` : ''}
${showTax ? `<div><span>${esc(s.taxLabel || 'Tax')}</span><span>${inr(q.taxTotal, sym)}</span></div>` : ''}
<div class="g"><span>Total</span><span>${inr(q.total, sym)}</span></div></div>
${q.notes ? `<div class="sec"><h4>Notes</h4><p>${esc(q.notes)}</p></div>` : ''}
${q.terms ? `<div class="sec"><h4>Terms &amp; conditions</h4><p>${esc(q.terms)}</p></div>` : ''}
<div class="foot">${esc(s.footerNote || '')}</div>
</div></div></body></html>`;
};

module.exports = { renderQuotationHtml };
