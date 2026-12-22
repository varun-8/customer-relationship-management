import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { amountInWords, dmy, mergeTemplate } from './quoteMath';

// Strict executive monochrome (black & white) palette — crisp, timeless, print-safe.
const INK = [17, 17, 17];         // #111111
const BODY = [55, 65, 81];        // #374151
const MUTED = [107, 114, 128];    // #6B7280
const RULE = [209, 213, 219];     // #D1D5DB
const LIGHT_RULE = [229, 231, 235]; // #E5E7EB
const TINT = [243, 244, 246];     // #F3F4F6
const ALT_ROW = [249, 250, 251];  // #F9FAFB
const WHITE = [255, 255, 255];

// jsPDF's built-in fonts cannot draw the rupee glyph cleanly, so PDF amounts use "Rs."
const money = (n, sym) => `${sym === '₹' ? 'Rs. ' : sym}${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

const imgFormat = (dataUrl) => (/jpe?g/i.test(dataUrl) ? 'JPEG' : 'PNG');

/**
 * Generates a clean, black-and-white, print-ready executive quotation PDF with company logo.
 * Returns the jsPDF instance (call .save() or .output()).
 */
export const buildQuotationPdf = (q, branding = {}, settings = {}) => {
  const tpl = mergeTemplate(settings);
  const sym = settings.currencySymbol || '₹';
  const doc = new jsPDF({ unit: 'mm', format: tpl.paperSize === 'letter' ? 'letter' : 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 15;
  const contentW = W - 2 * M;
  const bottomLimit = H - 20;
  const docTitle = String(q.documentTitle || tpl.documentTitle || 'QUOTATION').toUpperCase();
  const isModern = tpl.layout === 'modern';
  const isMinimal = tpl.layout === 'minimal';

  // ---- Top rule ----
  if (!isMinimal) {
    doc.setFillColor(...INK).rect(0, 0, W, isModern ? 3.2 : 2.2, 'F');
  }

  // ---- Header: Company Logo + Details (left) | Title + Key Meta (right) ----
  const headerTop = isMinimal ? 14 : 12;
  const logo = tpl.showLogo !== false && typeof branding.logoImage === 'string' && /^data:image\/(png|jpe?g|webp)/i.test(branding.logoImage)
    ? branding.logoImage
    : null;

  const logoSize = 18;
  const brandX = logo ? M + logoSize + 5 : M;
  const rightW = 60;
  const brandMaxW = contentW - (brandX - M) - rightW - 8;

  if (logo) {
    doc.setDrawColor(...LIGHT_RULE).setLineWidth(0.25).setFillColor(...WHITE);
    doc.roundedRect(M, headerTop, logoSize, logoSize, 1.5, 1.5, 'FD');
    try {
      doc.addImage(logo, imgFormat(logo), M + 1, headerTop + 1, logoSize - 2, logoSize - 2);
    } catch (e) {
      // keep PDF generation resilient even if an uploaded image is corrupted
    }
  }

  const companyName = String(branding.appName || 'Vasantham Tiles & Sanitary Wares');
  const nameLines = doc.splitTextToSize(companyName, brandMaxW);
  doc.setTextColor(...INK).setFont('helvetica', 'bold').setFontSize(13.5);
  doc.text(nameLines, brandX, headerTop + 4.8);

  const infoLines = [];
  if (tpl.showTagline && branding.tagline) infoLines.push(String(branding.tagline));
  if (tpl.showAddress && branding.address) infoLines.push(String(branding.address));
  const contactParts = [
    tpl.showPhone && branding.phone ? `Tel: ${branding.phone}` : '',
    tpl.showGstin && branding.gstin ? `${settings.taxLabel || 'GSTIN'}: ${branding.gstin}` : '',
    tpl.headerEmail || '',
    tpl.headerWebsite || '',
  ].filter(Boolean);
  if (contactParts.length) infoLines.push(contactParts.join('  |  '));

  const wrappedInfo = infoLines.flatMap((line) => doc.splitTextToSize(line, brandMaxW));
  let infoY = headerTop + 4.8 + nameLines.length * 4.8;
  if (wrappedInfo.length) {
    doc.setFont('helvetica', 'normal').setFontSize(8.2).setTextColor(...BODY);
    doc.text(wrappedInfo, brandX, infoY);
    infoY += wrappedInfo.length * 3.9;
  }

  // Right heading
  doc.setFont('helvetica', 'bold').setFontSize(19).setTextColor(...INK);
  doc.text(docTitle, W - M, headerTop + 6, { align: 'right' });
  let rightY = headerTop + 10.6;
  if (tpl.documentSubtitle) {
    const subLines = doc.splitTextToSize(String(tpl.documentSubtitle), rightW);
    doc.setFont('helvetica', 'normal').setFontSize(8.3).setTextColor(...MUTED);
    doc.text(subLines, W - M, rightY, { align: 'right' });
    rightY += subLines.length * 3.8 + 1;
  }
  doc.setFont('helvetica', 'bold').setFontSize(9).setTextColor(...INK);
  doc.text(String(q.number || ''), W - M, rightY, { align: 'right' });
  rightY += 4.2;
  if (tpl.showWatermarkStatus && q.status && q.status !== 'sent') {
    doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(...MUTED);
    doc.text(`[${String(q.status).toUpperCase()}]`, W - M, rightY, { align: 'right' });
    rightY += 3.5;
  }

  const dividerY = Math.max(headerTop + (logo ? logoSize : 12), infoY, rightY) + 4;
  doc.setDrawColor(...INK).setLineWidth(isMinimal ? 0.5 : 0.7).line(M, dividerY, W - M, dividerY);

  // ---- Two-column: Bill To & Quotation Details ----
  const metaTop = dividerY + 6;
  const colGap = 8;
  const leftW = (contentW - colGap) * 0.56;
  const metaRightW = (contentW - colGap) * 0.44;
  const rightX = M + leftW + colGap;

  const custNameLines = doc.splitTextToSize(String(q.customerName || 'Customer'), leftW - 6);
  const custDetails = [];
  if (tpl.showCustomerId && q.customerId) custDetails.push(`Customer ID: ${q.customerId}`);
  if (tpl.showPreparedForPhone && q.phone) custDetails.push(`Phone: ${q.phone}`);
  if (tpl.showSiteLocation && q.siteLocation) custDetails.push(...doc.splitTextToSize(`Site Address: ${q.siteLocation}`, leftW - 6));

  const issuedDate = dmy(q.createdAt ? new Date(q.createdAt).toISOString() : new Date().toISOString());
  const metaPairs = [
    ['Quotation No.', String(q.number || '—')],
    issuedDate ? ['Issue Date', issuedDate] : null,
    tpl.showValidUntil && q.validUntil ? ['Valid Until', dmy(q.validUntil)] : null,
    tpl.showSalesperson && (q.salesperson || q.createdBy?.name) ? ['Prepared By', String(q.salesperson || q.createdBy?.name)] : null,
  ].filter(Boolean);

  const leftH = 8 + custNameLines.length * 4.8 + custDetails.length * 4.1;
  const rightH = 8 + metaPairs.length * 4.5;
  const boxH = Math.max(20, leftH, rightH) + 3;

  doc.setDrawColor(...RULE).setLineWidth(0.25).setFillColor(...WHITE);
  doc.rect(M, metaTop, leftW, boxH, 'FD');
  doc.setDrawColor(...INK).setLineWidth(0.8).line(M, metaTop, M, metaTop + boxH);
  doc.setFont('helvetica', 'bold').setFontSize(7.2).setTextColor(...MUTED);
  doc.text('QUOTATION FOR', M + 4, metaTop + 5);
  doc.setFont('helvetica', 'bold').setFontSize(10.5).setTextColor(...INK);
  doc.text(custNameLines, M + 4, metaTop + 10.2);
  if (custDetails.length) {
    doc.setFont('helvetica', 'normal').setFontSize(8.3).setTextColor(...BODY);
    doc.text(custDetails, M + 4, metaTop + 10.2 + custNameLines.length * 4.8);
  }

  doc.setDrawColor(...RULE).setLineWidth(0.25).setFillColor(...ALT_ROW);
  doc.rect(rightX, metaTop, metaRightW, boxH, 'FD');
  doc.setFont('helvetica', 'bold').setFontSize(7.2).setTextColor(...MUTED);
  doc.text('DOCUMENT DETAILS', rightX + 4, metaTop + 5);
  let dy = metaTop + 10.2;
  metaPairs.forEach(([k, v]) => {
    doc.setFont('helvetica', 'normal').setFontSize(8.2).setTextColor(...MUTED);
    doc.text(k, rightX + 4, dy);
    doc.setFont('helvetica', 'bold').setTextColor(...INK);
    doc.text(String(v).slice(0, 28), rightX + metaRightW - 4, dy, { align: 'right' });
    dy += 4.5;
  });

  // ---- Line items table (clean B&W, optional room groups) ----
  const hasLineTax = (q.lines || []).some((l) => Number(l.taxPct) > 0);
  const showTaxCol = tpl.showTaxCol === 'always' || (tpl.showTaxCol !== 'never' && (hasLineTax || (q.taxTotal || 0) > 0));
  const showDiscCol = Boolean(tpl.showDiscountCol) && (q.lines || []).some((l) => Number(l.discountPct) > 0);

  const headRow = ['#', 'Description', 'Qty', 'Rate'];
  if (showDiscCol) headRow.push('Disc.');
  if (showTaxCol) headRow.push(settings.taxLabel || 'Tax');
  headRow.push('Amount');

  const buildPdfRow = (l, idx) => {
    const descParts = [`${l.name}${tpl.showItemSize && l.size ? ` (${l.size})` : ''}`];
    const subParts = [];
    if (tpl.showItemCategory && l.category) subParts.push(l.category);
    if (tpl.showAreaDetails && Number(l.area) > 0) subParts.push(`${l.area} sq.ft + ${l.wastagePct || 0}% wastage`);
    if (tpl.showCoverageInfo && Number(l.coveragePerUnit) > 0) subParts.push(`Coverage: ${l.coveragePerUnit} sq.ft/${l.unit || 'unit'}`);
    if (subParts.length) descParts.push(subParts.join('  |  '));

    const row = [idx, descParts.join('\n'), `${l.qty} ${l.unit}`, money(l.rate, sym)];
    if (showDiscCol) row.push(Number(l.discountPct) > 0 ? `${l.discountPct}%` : '—');
    if (showTaxCol) row.push(Number(l.taxPct) > 0 ? `${l.taxPct}%` : '—');
    row.push(money(l.amount, sym));
    return row;
  };

  const hasRooms = (q.lines || []).some((l) => String(l.room || '').trim());
  const bodyRows = [];
  if (hasRooms) {
    const groups = new Map();
    (q.lines || []).forEach((l) => {
      const key = String(l.room || '').trim() || 'General Items';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(l);
    });
    let idx = 1;
    const totalCols = headRow.length;
    for (const [roomName, items] of groups.entries()) {
      const roomSum = items.reduce((s, x) => s + Number(x.amount || 0), 0);
      bodyRows.push([
        {
          content: `${roomName.toUpperCase()}   —   Subtotal: ${money(roomSum, sym)}`,
          colSpan: totalCols,
          styles: {
            fillColor: TINT,
            textColor: INK,
            fontStyle: 'bold',
            fontSize: 8,
            cellPadding: { top: 2.3, bottom: 2.3, left: 3, right: 3 },
          },
        },
      ]);
      items.forEach((l) => bodyRows.push(buildPdfRow(l, idx++)));
    }
  } else {
    (q.lines || []).forEach((l, i) => bodyRows.push(buildPdfRow(l, i + 1)));
  }

  const columnStyles = { 0: { cellWidth: 9, halign: 'center' } };
  let colIdx = 2;
  columnStyles[colIdx++] = { halign: 'right', cellWidth: 21 };
  columnStyles[colIdx++] = { halign: 'right', cellWidth: 24 };
  if (showDiscCol) columnStyles[colIdx++] = { halign: 'right', cellWidth: 14 };
  if (showTaxCol) columnStyles[colIdx++] = { halign: 'right', cellWidth: 14 };
  columnStyles[colIdx] = { halign: 'right', cellWidth: 28, fontStyle: 'bold' };

  autoTable(doc, {
    startY: metaTop + boxH + 7,
    margin: { left: M, right: M, bottom: 22 },
    head: [headRow],
    body: bodyRows,
    styles: {
      font: 'helvetica',
      fontSize: tpl.compactRows ? 8.2 : 8.8,
      cellPadding: tpl.compactRows ? 2 : 2.8,
      textColor: INK,
      lineColor: LIGHT_RULE,
      lineWidth: 0.15,
    },
    headStyles: isMinimal
      ? { fillColor: WHITE, textColor: INK, fontStyle: 'bold', fontSize: 8.2, lineColor: INK, lineWidth: 0.35 }
      : { fillColor: INK, textColor: WHITE, fontStyle: 'bold', fontSize: 8.2 },
    columnStyles,
    alternateRowStyles: { fillColor: ALT_ROW },
  });

  // ---- Summary block: Amount in Words + Payment Details (left) | Totals (right) ----
  let y = doc.lastAutoTable.finalY + 7;
  const totalRows = [['Subtotal', money(q.subtotal, sym)]];
  if (Number(q.lineDiscountTotal) > 0) totalRows.push(['Item Discounts', `- ${money(q.lineDiscountTotal, sym)}`]);
  if (Number(q.overallDiscount) > 0) totalRows.push(['Additional Discount', `- ${money(q.overallDiscount, sym)}`]);
  if (Number(q.lineDiscountTotal) === 0 && Number(q.overallDiscount) === 0 && Number(q.discountTotal) > 0) {
    totalRows.push(['Discount', `- ${money(q.discountTotal, sym)}`]);
  }
  if ((q.taxTotal || 0) > 0 || tpl.showTaxCol === 'always') {
    totalRows.push([settings.taxLabel || 'GST', money(q.taxTotal, sym)]);
  }
  (q.additionalCharges || []).forEach((ch) => {
    if (ch?.label && Number(ch.amount) > 0) {
      totalRows.push([String(ch.label).slice(0, 28), money(ch.amount, sym)]);
    }
  });

  const hasOrderConf = Boolean(q.orderConfirmation?.confirmedAt);
  const advanceRows = hasOrderConf
    ? [
        ['Advance Paid', money(q.orderConfirmation.advancePaid, sym)],
        ['Balance Due', money(q.orderConfirmation.balanceDue, sym)],
      ]
    : [];

  const leftInfoW = contentW * 0.54;
  const totW = contentW * 0.42;
  const totX = W - M - totW;

  const wordsLines = tpl.showAmountInWords
    ? doc.splitTextToSize(amountInWords(q.total, sym), leftInfoW - 8)
    : [];
  const paymentEntries = tpl.showPaymentDetails
    ? [
        tpl.bankName ? `Bank: ${tpl.bankName}` : '',
        tpl.accountName ? `A/C Name: ${tpl.accountName}` : '',
        tpl.accountNumber ? `A/C No.: ${tpl.accountNumber}` : '',
        tpl.ifscCode ? `IFSC: ${tpl.ifscCode}` : '',
        tpl.upiId ? `UPI: ${tpl.upiId}` : '',
      ].filter(Boolean).flatMap((line) => doc.splitTextToSize(line, leftInfoW - 8))
    : [];

  const leftInfoH = (wordsLines.length ? 8 + wordsLines.length * 4 + 3 : 0)
    + (paymentEntries.length ? 8 + paymentEntries.length * 4 : 0);
  const totH = 8 + totalRows.length * 5.6 + 11 + (advanceRows.length ? advanceRows.length * 5.2 + 3 : 0);
  const summaryH = Math.max(leftInfoH, totH);

  if (y + summaryH > bottomLimit) {
    doc.addPage();
    y = 18;
  }

  let ly = y;
  if (wordsLines.length) {
    const wh = 8 + wordsLines.length * 4;
    doc.setDrawColor(...RULE).setLineWidth(0.25).setFillColor(...ALT_ROW).rect(M, ly, leftInfoW, wh, 'FD');
    doc.setFont('helvetica', 'bold').setFontSize(7).setTextColor(...MUTED).text('AMOUNT IN WORDS', M + 4, ly + 4.5);
    doc.setFont('helvetica', 'bold').setFontSize(8.3).setTextColor(...INK).text(wordsLines, M + 4, ly + 8.6);
    ly += wh + 3.5;
  }
  if (paymentEntries.length) {
    const ph = 8 + paymentEntries.length * 4;
    doc.setDrawColor(...RULE).setLineWidth(0.25).setFillColor(...WHITE).rect(M, ly, leftInfoW, ph, 'FD');
    doc.setFont('helvetica', 'bold').setFontSize(7).setTextColor(...MUTED).text('BANK / PAYMENT DETAILS', M + 4, ly + 4.5);
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...BODY).text(paymentEntries, M + 4, ly + 8.6);
  }

  doc.setDrawColor(...RULE).setLineWidth(0.25).setFillColor(...WHITE).rect(totX, y, totW, totH, 'FD');
  let ty = y + 6.5;
  doc.setFont('helvetica', 'normal').setFontSize(8.6).setTextColor(...BODY);
  totalRows.forEach(([k, v]) => {
    doc.text(k, totX + 4, ty);
    doc.text(v, totX + totW - 4, ty, { align: 'right' });
    ty += 5.5;
  });
  doc.setDrawColor(...INK).setLineWidth(0.6).line(totX + 4, ty - 1.5, totX + totW - 4, ty - 1.5);
  doc.setFont('helvetica', 'bold').setFontSize(11.5).setTextColor(...INK);
  doc.text('Grand Total', totX + 4, ty + 4.6);
  doc.text(money(q.total, sym), totX + totW - 4, ty + 4.6, { align: 'right' });
  doc.setDrawColor(...INK).setLineWidth(0.6).line(totX + 4, ty + 6.8, totX + totW - 4, ty + 6.8);

  if (advanceRows.length) {
    let ay = ty + 11.4;
    doc.setFont('helvetica', 'bold').setFontSize(8.6).setTextColor(...BODY);
    advanceRows.forEach(([k, v]) => {
      doc.text(k, totX + 4, ay);
      doc.text(v, totX + totW - 4, ay, { align: 'right' });
      ay += 5.2;
    });
  }

  y += summaryH + 8;

  // ---- Notes & Terms ----
  const writeSection = (title, text) => {
    const cleanText = String(text || '').trim();
    if (!cleanText) return;
    const lines = doc.splitTextToSize(cleanText, contentW);
    if (y + 9 + lines.length * 4.1 > bottomLimit) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold').setFontSize(7.4).setTextColor(...MUTED).text(title.toUpperCase(), M, y);
    doc.setDrawColor(...LIGHT_RULE).setLineWidth(0.2).line(M, y + 1.5, W - M, y + 1.5);
    doc.setFont('helvetica', 'normal').setFontSize(8.4).setTextColor(...BODY).text(lines, M, y + 5.8);
    y += 9 + lines.length * 4.1;
  };
  if (tpl.showNotes) writeSection('Notes', q.notes);
  if (tpl.showTerms) writeSection(tpl.termsHeading || 'Terms & Conditions', q.terms);

  // ---- Clean printed signature lines (no e-sign clutter) ----
  if (tpl.showCustomerSignature || tpl.showSignatory) {
    if (y + 24 > bottomLimit) {
      doc.addPage();
      y = 18;
    }
    const lineY = y + 14;
    if (tpl.showCustomerSignature) {
      doc.setDrawColor(...INK).setLineWidth(0.3).line(M, lineY, M + 60, lineY);
      doc.setFont('helvetica', 'bold').setFontSize(8.2).setTextColor(...INK);
      doc.text(String(tpl.customerSignatureLabel || 'Customer Acceptance'), M, lineY + 4.4);
      doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(...MUTED);
      doc.text('Signature & Date', M, lineY + 8.1);
    }
    if (tpl.showSignatory) {
      doc.setDrawColor(...INK).setLineWidth(0.3).line(W - M - 60, lineY, W - M, lineY);
      doc.setFont('helvetica', 'bold').setFontSize(8.2).setTextColor(...INK);
      doc.text(String(tpl.signatoryName || `For ${companyName}`), W - M, lineY + 4.4, { align: 'right' });
      doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(...MUTED);
      doc.text(String(tpl.signatoryLabel || 'Authorized Signatory'), W - M, lineY + 8.1, { align: 'right' });
    }
  }

  // ---- Monochrome Footer across pages ----
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(...RULE).setLineWidth(0.2).line(M, H - 13, W - M, H - 13);
    if (settings.footerNote) {
      doc.setFont('helvetica', 'normal').setFontSize(7.8).setTextColor(...MUTED);
      doc.text(String(settings.footerNote).slice(0, 95), M, H - 8.5);
    }
    doc.setFont('helvetica', 'normal').setFontSize(7.8).setTextColor(...MUTED);
    doc.text(`${q.number || ''}  |  Page ${p} of ${pages}`, W - M, H - 8.5, { align: 'right' });
  }

  return doc;
};

const logoDataCache = new Map();

const toDataUrl = async (url) => {
  const res = await fetch(url);
  if (!res.ok) return '';
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read logo image'));
    reader.readAsDataURL(blob);
  });
};

const resolveLogoBranding = async (branding = {}) => {
  const src = typeof branding?.logoImage === 'string' ? branding.logoImage.trim() : '';
  if (src && /^data:image\/(png|jpe?g|webp)/i.test(src)) return branding;

  const candidates = src ? [src, './logo.png', '/logo.png'] : ['./logo.png', '/logo.png'];
  for (const candidate of candidates) {
    if (logoDataCache.has(candidate)) {
      return { ...branding, logoImage: logoDataCache.get(candidate) };
    }
    try {
      const dataUrl = await toDataUrl(candidate);
      if (/^data:image\/(png|jpe?g|webp)/i.test(dataUrl)) {
        logoDataCache.set(candidate, dataUrl);
        return { ...branding, logoImage: dataUrl };
      }
    } catch (e) {
      // try next fallback cleanly
    }
  }
  return branding;
};

export const downloadQuotationPdf = async (q, branding, settings) => {
  const resolvedBranding = await resolveLogoBranding(branding);
  const safeNum = String(q?.number || 'Quotation').replace(/[^A-Za-z0-9-]+/g, '_');
  const safeName = String(q?.customerName || 'Customer').replace(/[^A-Za-z0-9]+/g, '_');
  buildQuotationPdf(q, resolvedBranding, settings).save(`${safeNum}_${safeName}.pdf`);
};

export const printQuotationPdf = async (q, branding, settings) => {
  const resolvedBranding = await resolveLogoBranding(branding);
  const doc = buildQuotationPdf(q, resolvedBranding, settings);
  doc.autoPrint();
  const url = doc.output('bloburl');
  const win = window.open(url, '_blank');
  if (!win) {
    throw new Error('Pop-up blocked by browser. Please allow pop-ups or download the PDF instead.');
  }
};
