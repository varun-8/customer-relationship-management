import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { dmy } from './quoteMath';

const hexToRgb = (hex) => {
  const h = String(hex || '#2563EB').replace('#', '');
  const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0');
  return [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)];
};
// jsPDF's built-in fonts cannot draw the rupee sign, so the PDF writes amounts as "Rs."
const money = (n, sym) => `${sym === '₹' ? 'Rs. ' : sym}${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

/** Branded quotation PDF. Returns the jsPDF document (call .save or .output on it). */
export const buildQuotationPdf = (q, branding = {}, settings = {}) => {
  const sym = settings.currencySymbol || '₹';
  const color = hexToRgb(branding.primaryColor);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const M = 14;

  doc.setFillColor(...color);
  doc.rect(0, 0, W, 5, 'F');

  let x = M;
  const logo = typeof branding.logoImage === 'string' && /^data:image\/(png|jpe?g)/.test(branding.logoImage) ? branding.logoImage : null;
  if (logo) {
    try { doc.addImage(logo, /png/.test(logo) ? 'PNG' : 'JPEG', M, 11, 16, 16); x = M + 20; } catch (e) { x = M; }
  }
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold').setFontSize(15).text(String(branding.appName || 'Quotation'), x, 17);
  doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(100, 116, 139);
  const sub = [branding.tagline, branding.address].filter(Boolean).join('  |  ');
  if (sub) doc.text(doc.splitTextToSize(sub, W - x - 70), x, 22);
  const contact = [branding.phone && `Phone: ${branding.phone}`, branding.gstin && `${settings.taxLabel || 'GSTIN'}: ${branding.gstin}`].filter(Boolean).join('   ');
  if (contact) doc.text(contact, x, 29);

  doc.setFont('helvetica', 'bold').setFontSize(18).setTextColor(...color).text('QUOTATION', W - M, 17, { align: 'right' });
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(71, 85, 105);
  doc.text(String(q.number), W - M, 23, { align: 'right' });
  doc.text(`Date: ${dmy(q.createdAt ? new Date(q.createdAt).toISOString() : new Date().toISOString())}`, W - M, 28, { align: 'right' });
  if (q.validUntil) doc.text(`Valid until: ${dmy(q.validUntil)}`, W - M, 33, { align: 'right' });

  // customer
  const top = 40;
  doc.setDrawColor(226, 232, 240).setFillColor(248, 250, 252);
  doc.roundedRect(M, top, W - 2 * M, 20, 2, 2, 'FD');
  doc.setFillColor(...color).rect(M, top + 3, 1.2, 14, 'F');
  doc.setFontSize(7.5).setTextColor(148, 163, 184).setFont('helvetica', 'bold');
  doc.text('PREPARED FOR', M + 6, top + 6.5);
  doc.setFontSize(11.5).setTextColor(15, 23, 42).text(String(q.customerName || ''), M + 6, top + 12.5);
  doc.setFont('helvetica', 'normal').setFontSize(8.8).setTextColor(71, 85, 105);
  const where = [q.phone, q.siteLocation].filter(Boolean).join('   |   ');
  if (where) doc.text(where.slice(0, 110), M + 6, top + 17.5);

  autoTable(doc, {
    startY: top + 26,
    margin: { left: M, right: M },
    head: [['#', 'Item', 'Qty', 'Rate', 'Disc.', 'Amount']],
    body: (q.lines || []).map((l, i) => [
      i + 1,
      `${l.name}${l.size ? `  (${l.size})` : ''}${l.category ? `\n${l.category}` : ''}${l.area > 0 ? `\n${l.area} area + ${l.wastagePct}% wastage` : ''}`,
      `${l.qty} ${l.unit}`,
      money(l.rate, sym),
      l.discountPct > 0 ? `${l.discountPct}%` : '-',
      money(l.amount, sym),
    ]),
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 2.6, textColor: [15, 23, 42], lineColor: [226, 232, 240], lineWidth: 0.1 },
    headStyles: { fillColor: color, textColor: 255, fontStyle: 'bold', fontSize: 8.5 },
    columnStyles: { 0: { cellWidth: 9, halign: 'center' }, 2: { halign: 'right', cellWidth: 24 }, 3: { halign: 'right', cellWidth: 26 }, 4: { halign: 'right', cellWidth: 16 }, 5: { halign: 'right', cellWidth: 30, fontStyle: 'bold' } },
    alternateRowStyles: { fillColor: [250, 251, 253] },
  });

  let y = doc.lastAutoTable.finalY + 6;
  const rows = [['Subtotal', money(q.subtotal, sym)]];
  if (q.discountTotal > 0) rows.push(['Discount', `- ${money(q.discountTotal, sym)}`]);
  if (q.taxTotal > 0) rows.push([settings.taxLabel || 'Tax', money(q.taxTotal, sym)]);
  if (y + rows.length * 6 + 24 > 285) { doc.addPage(); y = 20; }
  doc.setFontSize(9.5).setFont('helvetica', 'normal').setTextColor(71, 85, 105);
  rows.forEach(([k, v]) => { doc.text(k, W - M - 62, y); doc.text(v, W - M, y, { align: 'right' }); y += 6; });
  doc.setDrawColor(...color).setLineWidth(0.5).line(W - M - 62, y - 2, W - M, y - 2);
  doc.setFont('helvetica', 'bold').setFontSize(13).setTextColor(15, 23, 42);
  doc.text('Total', W - M - 62, y + 5);
  doc.setTextColor(...color).text(money(q.total, sym), W - M, y + 5, { align: 'right' });
  y += 14;

  const block = (title, text) => {
    if (!text) return;
    const lines = doc.splitTextToSize(String(text), W - 2 * M);
    if (y + 10 + lines.length * 4.4 > 285) { doc.addPage(); y = 20; }
    doc.setFont('helvetica', 'bold').setFontSize(8).setTextColor(148, 163, 184).text(title, M, y);
    doc.setFont('helvetica', 'normal').setFontSize(8.8).setTextColor(51, 65, 85).text(lines, M, y + 5);
    y += 9 + lines.length * 4.4;
  };
  block('NOTES', q.notes);
  block('TERMS & CONDITIONS', q.terms);
  if (settings.footerNote) {
    doc.setFontSize(9).setTextColor(100, 116, 139).text(String(settings.footerNote), M, 290);
  }
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(148, 163, 184);
    doc.text(`${q.number}  |  Page ${p} of ${pages}`, W - M, 290, { align: 'right' });
  }
  return doc;
};

export const downloadQuotationPdf = (q, branding, settings) => {
  buildQuotationPdf(q, branding, settings).save(`${q.number}_${String(q.customerName || 'Quotation').replace(/[^A-Za-z0-9]+/g, '_')}.pdf`);
};

export const printQuotationPdf = (q, branding, settings) => {
  const doc = buildQuotationPdf(q, branding, settings);
  doc.autoPrint();
  const url = doc.output('bloburl');
  window.open(url, '_blank');
};
