import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { amountInWords, dmy, mergeTemplate } from './quoteMath';

const hexToRgb = (hex) => {
  const raw = String(hex || '').trim();
  if (!/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(raw)) return [37, 99, 235];
  const h = raw.slice(1);
  const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)];
};

// jsPDF's built-in fonts cannot draw the rupee sign, so the PDF writes amounts as "Rs."
const money = (n, sym) => `${sym === '₹' ? 'Rs. ' : sym}${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

const STATUS_STYLE = {
  draft: { label: 'DRAFT', fill: [241, 245, 249], text: [71, 85, 105] },
  sent: { label: 'SENT', fill: [219, 234, 254], text: [29, 78, 216] },
  accepted: { label: 'ACCEPTED', fill: [220, 252, 231], text: [21, 128, 61] },
  declined: { label: 'DECLINED', fill: [254, 226, 226], text: [185, 28, 28] },
};

/** Branded, customizable quotation PDF. Returns the jsPDF document (call .save or .output on it). */
export const buildQuotationPdf = (q, branding = {}, settings = {}) => {
  const tpl = mergeTemplate(settings);
  const sym = settings.currencySymbol || '₹';
  const color = hexToRgb(tpl.accentColor || branding.primaryColor);
  const doc = new jsPDF({ unit: 'mm', format: tpl.paperSize === 'letter' ? 'letter' : 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 14;
  const bottomLimit = H - 18;
  const docTitle = String(q.documentTitle || tpl.documentTitle || 'QUOTATION').toUpperCase();
  const isModern = tpl.layout === 'modern';
  const isMinimal = tpl.layout === 'minimal';

  // ---- Header ----
  const logo = tpl.showLogo && typeof branding.logoImage === 'string' && /^data:image\/(png|jpe?g|webp)/i.test(branding.logoImage)
    ? branding.logoImage
    : null;

  const infoLines = [];
  if (tpl.showTagline && branding.tagline) infoLines.push(String(branding.tagline));
  if (tpl.showAddress && branding.address) infoLines.push(String(branding.address));
  const contactParts = [
    tpl.showPhone && branding.phone ? `Phone: ${branding.phone}` : '',
    tpl.showGstin && branding.gstin ? `${settings.taxLabel || 'GSTIN'}: ${branding.gstin}` : '',
    tpl.headerEmail || '',
    tpl.headerWebsite || '',
  ].filter(Boolean);
  if (contactParts.length) infoLines.push(contactParts.join('  |  '));

  const brandX = logo ? M + 20 : M;
  const rightMetaW = 62;
  const brandMaxW = W - brandX - rightMetaW - 6;
  const wrappedInfo = infoLines.flatMap((line) => doc.splitTextToSize(line, brandMaxW));
  const subtitleLines = tpl.documentSubtitle ? doc.splitTextToSize(String(tpl.documentSubtitle), rightMetaW) : [];
  const rightBadgeH = tpl.showWatermarkStatus && q.status ? 7 : 0;
  const leftBottom = Math.max(logo ? 29 : 20, 17 + wrappedInfo.length * 4);
  const rightBottom = 18 + subtitleLines.length * 4 + rightBadgeH;
  const headerBottom = Math.max(leftBottom, rightBottom);

  if (isModern) {
    const bannerH = Math.max(34, headerBottom + 4);
    doc.setFillColor(...color).rect(0, 0, W, bannerH, 'F');
    if (logo) {
      doc.setFillColor(255, 255, 255).roundedRect(M, 9, 17, 17, 2, 2, 'F');
      try {
        doc.addImage(logo, /jpe?g/i.test(logo) ? 'JPEG' : 'PNG', M + 1, 10, 15, 15);
      } catch (e) {
        // ignore bad image data
      }
    }
    doc.setTextColor(255, 255, 255).setFont('helvetica', 'bold').setFontSize(14.5);
    doc.text(String(branding.appName || 'Quotation'), brandX, 14.5);
    doc.setFont('helvetica', 'normal').setFontSize(8.2).setTextColor(241, 245, 249);
    if (wrappedInfo.length) doc.text(wrappedInfo, brandX, 19.5);

    doc.setFont('helvetica', 'bold').setFontSize(16.5).setTextColor(255, 255, 255);
    doc.text(docTitle, W - M, 14.5, { align: 'right' });
    let rightY = 19.5;
    if (subtitleLines.length) {
      doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(241, 245, 249);
      doc.text(subtitleLines, W - M, rightY, { align: 'right' });
      rightY += subtitleLines.length * 4 + 1;
    }
    if (tpl.showWatermarkStatus && q.status) {
      const st = STATUS_STYLE[q.status] || STATUS_STYLE.draft;
      doc.setFillColor(255, 255, 255).roundedRect(W - M - 24, rightY - 1, 24, 5.5, 2.5, 2.5, 'F');
      doc.setFont('helvetica', 'bold').setFontSize(7).setTextColor(...color);
      doc.text(st.label, W - M - 12, rightY + 2.9, { align: 'center' });
    }
    var metaTop = bannerH + 6;
  } else {
    if (!isMinimal) {
      doc.setFillColor(...color).rect(0, 0, W, 4.5, 'F');
    }
    if (logo) {
      try {
        doc.addImage(logo, /jpe?g/i.test(logo) ? 'JPEG' : 'PNG', M, 10, 16, 16);
      } catch (e) {
        // ignore bad image data
      }
    }
    doc.setTextColor(15, 23, 42).setFont('helvetica', 'bold').setFontSize(15);
    doc.text(String(branding.appName || 'Quotation'), brandX, 14.5);
    doc.setFont('helvetica', 'normal').setFontSize(8.2).setTextColor(100, 116, 139);
    if (wrappedInfo.length) doc.text(wrappedInfo, brandX, 19.5);

    doc.setFont('helvetica', 'bold').setFontSize(17.5).setTextColor(...(isMinimal ? [15, 23, 42] : color));
    doc.text(docTitle, W - M, 14.5, { align: 'right' });
    let rightY = 19.5;
    if (subtitleLines.length) {
      doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(100, 116, 139);
      doc.text(subtitleLines, W - M, rightY, { align: 'right' });
      rightY += subtitleLines.length * 4 + 1;
    }
    if (tpl.showWatermarkStatus && q.status) {
      const st = STATUS_STYLE[q.status] || STATUS_STYLE.draft;
      doc.setFillColor(...st.fill).roundedRect(W - M - 24, rightY - 1, 24, 5.5, 2.5, 2.5, 'F');
      doc.setFont('helvetica', 'bold').setFontSize(7).setTextColor(...st.text);
      doc.text(st.label, W - M - 12, rightY + 2.9, { align: 'center' });
    }

    const dividerY = headerBottom + 2;
    if (isMinimal) {
      doc.setDrawColor(...color).setLineWidth(0.7).line(M, dividerY, W - M, dividerY);
    } else {
      doc.setDrawColor(226, 232, 240).setLineWidth(0.3).line(M, dividerY, W - M, dividerY);
    }
    var metaTop = dividerY + 5;
  }

  // ---- Two-column Prepared For & Quotation Details ----
  const colGap = 5;
  const leftW = (W - 2 * M - colGap) * 0.56;
  const rightW = (W - 2 * M - colGap) * 0.44;
  const rightX = M + leftW + colGap;

  const custNameLines = doc.splitTextToSize(String(q.customerName || ''), leftW - 10);
  const custLines = [];
  if (tpl.showCustomerId && q.customerId) custLines.push(`Customer ID: ${q.customerId}`);
  if (tpl.showPreparedForPhone && q.phone) custLines.push(`Phone: ${q.phone}`);
  if (tpl.showSiteLocation && q.siteLocation) custLines.push(...doc.splitTextToSize(`Site: ${q.siteLocation}`, leftW - 10));

  const issuedDate = dmy(q.createdAt ? new Date(q.createdAt).toISOString() : new Date().toISOString());
  const detailPairs = [
    ['Quotation No.', String(q.number || '')],
    issuedDate ? ['Issue Date', issuedDate] : null,
    tpl.showValidUntil && q.validUntil ? ['Valid Until', dmy(q.validUntil)] : null,
    tpl.showSalesperson && (q.salesperson || q.createdBy?.name) ? ['Prepared By', String(q.salesperson || q.createdBy?.name)] : null,
    ['Total Items', String((q.lines || []).length)],
  ].filter(Boolean);

  const leftCardContentH = 8 + custNameLines.length * 4.8 + custLines.length * 4.3 + 2;
  const cardH = Math.max(22, leftCardContentH, 8 + detailPairs.length * 4.6);

  doc.setDrawColor(226, 232, 240).setLineWidth(0.25).setFillColor(248, 250, 252);
  doc.roundedRect(M, metaTop, leftW, cardH, 2, 2, 'FD');
  doc.setFillColor(...color).rect(M, metaTop + 2.5, 1.2, cardH - 5, 'F');
  doc.setFont('helvetica', 'bold').setFontSize(7.2).setTextColor(148, 163, 184);
  doc.text('PREPARED FOR', M + 5, metaTop + 5.5);
  doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(15, 23, 42);
  doc.text(custNameLines, M + 5, metaTop + 10.8);
  if (custLines.length) {
    doc.setFont('helvetica', 'normal').setFontSize(8.4).setTextColor(71, 85, 105);
    doc.text(custLines, M + 5, metaTop + 10.8 + custNameLines.length * 4.8);
  }

  doc.setDrawColor(226, 232, 240).setFillColor(248, 250, 252);
  doc.roundedRect(rightX, metaTop, rightW, cardH, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold').setFontSize(7.2).setTextColor(148, 163, 184);
  doc.text('QUOTATION DETAILS', rightX + 4.5, metaTop + 5.5);
  let dy = metaTop + 10.8;
  detailPairs.forEach(([k, v]) => {
    doc.setFont('helvetica', 'normal').setFontSize(8.3).setTextColor(100, 116, 139);
    doc.text(k, rightX + 4.5, dy);
    doc.setFont('helvetica', 'bold').setTextColor(15, 23, 42);
    doc.text(String(v).slice(0, 28), rightX + rightW - 4.5, dy, { align: 'right' });
    dy += 4.5;
  });

  // ---- Line items table ----
  const hasLineTax = (q.lines || []).some((l) => Number(l.taxPct) > 0);
  const showTaxCol = tpl.showTaxCol === 'always' || (tpl.showTaxCol !== 'never' && (hasLineTax || (q.taxTotal || 0) > 0));
  const showDiscCol = Boolean(tpl.showDiscountCol);

  const headRow = ['#', 'Item & Specifications', 'Qty', 'Rate'];
  if (showDiscCol) headRow.push('Disc.');
  if (showTaxCol) headRow.push(settings.taxLabel || 'Tax');
  headRow.push('Amount');

  const buildPdfRow = (l, idx) => {
    const descParts = [`${l.name}${tpl.showItemSize && l.size ? ` (${l.size})` : ''}`];
    if (tpl.showItemCategory && l.category) descParts.push(l.category);
    if (tpl.showAreaDetails && Number(l.area) > 0) descParts.push(`${l.area} sq.ft + ${l.wastagePct || 0}% wastage`);
    if (tpl.showCoverageInfo && Number(l.coveragePerUnit) > 0) descParts.push(`Coverage: ${l.coveragePerUnit} sq.ft/${l.unit || 'unit'}`);

    const row = [idx, descParts.join('\n'), `${l.qty} ${l.unit}`, money(l.rate, sym)];
    if (showDiscCol) row.push(Number(l.discountPct) > 0 ? `${l.discountPct}%` : '-');
    if (showTaxCol) row.push(Number(l.taxPct) > 0 ? `${l.taxPct}%` : '-');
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
          content: `${roomName.toUpperCase()}  —  Subtotal: ${money(roomSum, sym)}`,
          colSpan: totalCols,
          styles: {
            fillColor: [241, 245, 249],
            textColor: [15, 23, 42],
            fontStyle: 'bold',
            fontSize: 8.1,
            cellPadding: { top: 2.2, bottom: 2.2, left: 3, right: 3 },
          },
        },
      ]);
      items.forEach((l) => {
        bodyRows.push(buildPdfRow(l, idx++));
      });
    }
  } else {
    (q.lines || []).forEach((l, i) => {
      bodyRows.push(buildPdfRow(l, i + 1));
    });
  }

  const columnStyles = { 0: { cellWidth: 9, halign: 'center' } };
  let colIdx = 2;
  columnStyles[colIdx++] = { halign: 'right', cellWidth: 22 }; // Qty
  columnStyles[colIdx++] = { halign: 'right', cellWidth: 24 }; // Rate
  if (showDiscCol) columnStyles[colIdx++] = { halign: 'right', cellWidth: 14 };
  if (showTaxCol) columnStyles[colIdx++] = { halign: 'right', cellWidth: 15 };
  columnStyles[colIdx] = { halign: 'right', cellWidth: 28, fontStyle: 'bold' };

  autoTable(doc, {
    startY: metaTop + cardH + 5,
    margin: { left: M, right: M, bottom: 20 },
    head: [headRow],
    body: bodyRows,
    styles: {
      font: 'helvetica',
      fontSize: tpl.compactRows ? 8.3 : 8.9,
      cellPadding: tpl.compactRows ? 1.9 : 2.6,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.12,
    },
    headStyles: isMinimal
      ? { fillColor: [248, 250, 252], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 8.2, lineColor: color, lineWidth: 0.35 }
      : { fillColor: color, textColor: 255, fontStyle: 'bold', fontSize: 8.3 },
    columnStyles,
    alternateRowStyles: { fillColor: [250, 251, 253] },
  });

  // ---- Summary & Left Info Stack ----
  let y = doc.lastAutoTable.finalY + 6;
  const totalRows = [['Subtotal', money(q.subtotal, sym)]];
  if (Number(q.lineDiscountTotal) > 0) totalRows.push(['Item Discounts', `- ${money(q.lineDiscountTotal, sym)}`]);
  if (Number(q.overallDiscount) > 0) totalRows.push(['Extra Discount', `- ${money(q.overallDiscount, sym)}`]);
  if (Number(q.lineDiscountTotal) === 0 && Number(q.overallDiscount) === 0 && Number(q.discountTotal) > 0) {
    totalRows.push(['Discount', `- ${money(q.discountTotal, sym)}`]);
  }
  if ((q.taxTotal || 0) > 0 || tpl.showTaxCol === 'always') {
    totalRows.push([settings.taxLabel || 'Tax', money(q.taxTotal, sym)]);
  }
  (q.additionalCharges || []).forEach((ch) => {
    if (ch?.label && Number(ch.amount) > 0) {
      totalRows.push([String(ch.label).slice(0, 26), money(ch.amount, sym)]);
    }
  });
  const hasOrderConf = Boolean(q.orderConfirmation?.confirmedAt);
  const advanceRows = hasOrderConf
    ? [
        ['Advance Paid', money(q.orderConfirmation.advancePaid, sym)],
        ['Balance Due', money(q.orderConfirmation.balanceDue, sym)],
      ]
    : [];

  const leftInfoW = (W - 2 * M) * 0.54;
  const totW = (W - 2 * M) * 0.42;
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

  const leftH = (wordsLines.length ? 8 + wordsLines.length * 4 + 3 : 0)
    + (tpl.showSavingsBadge && Number(q.discountTotal) > 0 ? 8 : 0)
    + (paymentEntries.length ? 8 + paymentEntries.length * 4 : 0);
  const totH = 10 + totalRows.length * 5.6 + 10 + (advanceRows.length ? advanceRows.length * 5.4 + 3 : 0);
  const summaryH = Math.max(leftH, totH);

  if (y + summaryH > bottomLimit) {
    doc.addPage();
    y = 18;
  }

  // Left stack
  let ly = y;
  if (wordsLines.length) {
    const boxH = 7 + wordsLines.length * 4;
    doc.setDrawColor(226, 232, 240).setFillColor(248, 250, 252).roundedRect(M, ly, leftInfoW, boxH, 1.8, 1.8, 'FD');
    doc.setFont('helvetica', 'bold').setFontSize(7).setTextColor(148, 163, 184).text('AMOUNT IN WORDS', M + 4, ly + 4.5);
    doc.setFont('helvetica', 'bold').setFontSize(8.4).setTextColor(30, 41, 59).text(wordsLines, M + 4, ly + 8.7);
    ly += boxH + 3;
  }
  if (tpl.showSavingsBadge && Number(q.discountTotal) > 0) {
    doc.setDrawColor(167, 243, 208).setFillColor(236, 253, 245).roundedRect(M, ly, leftInfoW, 7, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold').setFontSize(8).setTextColor(4, 120, 87);
    doc.text(`Customer saves ${money(q.discountTotal, sym)} (${q.discountPct}%)`, M + 4, ly + 4.6);
    ly += 9.5;
  }
  if (paymentEntries.length) {
    const payH = 7 + paymentEntries.length * 4;
    doc.setDrawColor(226, 232, 240).setFillColor(248, 250, 252).roundedRect(M, ly, leftInfoW, payH, 1.8, 1.8, 'FD');
    doc.setFont('helvetica', 'bold').setFontSize(7).setTextColor(100, 116, 139).text('PAYMENT & BANK DETAILS', M + 4, ly + 4.5);
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(30, 41, 59);
    doc.text(paymentEntries, M + 4, ly + 8.5);
  }

  // Right Totals card
  doc.setDrawColor(226, 232, 240).setFillColor(255, 255, 255).roundedRect(totX, y, totW, totH - 2, 2, 2, 'FD');
  let ty = y + 6;
  doc.setFontSize(9).setFont('helvetica', 'normal').setTextColor(71, 85, 105);
  totalRows.forEach(([k, v]) => {
    doc.text(k, totX + 4, ty);
    doc.text(v, totX + totW - 4, ty, { align: 'right' });
    ty += 5.5;
  });
  doc.setDrawColor(...color).setLineWidth(0.5).line(totX + 4, ty - 1.5, totX + totW - 4, ty - 1.5);
  doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(15, 23, 42);
  doc.text('Grand Total', totX + 4, ty + 4.8);
  doc.setTextColor(...color).text(money(q.total, sym), totX + totW - 4, ty + 4.8, { align: 'right' });
  if (advanceRows.length) {
    let ay = ty + 10.2;
    doc.setFont('helvetica', 'bold').setFontSize(8.8);
    advanceRows.forEach(([k, v], idx) => {
      doc.setTextColor(idx === 0 ? 4 : 180, idx === 0 ? 120 : 83, idx === 0 ? 87 : 9);
      doc.text(k, totX + 4, ay);
      doc.text(v, totX + totW - 4, ay, { align: 'right' });
      ay += 5.2;
    });
  }

  y += summaryH + 6;

  // ---- Notes & Terms ----
  const block = (title, text) => {
    if (!text) return;
    const lines = doc.splitTextToSize(String(text), W - 2 * M);
    if (y + 9 + lines.length * 4.2 > bottomLimit) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold').setFontSize(7.8).setTextColor(148, 163, 184).text(title.toUpperCase(), M, y);
    doc.setFont('helvetica', 'normal').setFontSize(8.6).setTextColor(51, 65, 85).text(lines, M, y + 4.5);
    y += 8 + lines.length * 4.2;
  };
  if (tpl.showNotes) block('Notes', q.notes);
  if (tpl.showTerms) block(tpl.termsHeading || 'Terms & Conditions', q.terms);

  // ---- Signatures ----
  const custSigImg = typeof q.signature?.customerImage === 'string' && /^data:image\/(png|jpe?g|webp)/i.test(q.signature.customerImage)
    ? q.signature.customerImage
    : null;
  const authSigImg = typeof tpl.signatorySignatureImage === 'string' && /^data:image\/(png|jpe?g|webp)/i.test(tpl.signatorySignatureImage)
    ? tpl.signatorySignatureImage
    : null;
  const hasSigImages = Boolean(custSigImg || authSigImg);
  const sigSpaceNeeded = hasSigImages ? 38 : 26;

  if (tpl.showCustomerSignature || tpl.showSignatory || custSigImg) {
    if (y + sigSpaceNeeded > bottomLimit) {
      doc.addPage();
      y = 18;
    }
    const lineY = y + (hasSigImages ? 22 : 14);
    if (tpl.showCustomerSignature || custSigImg) {
      if (custSigImg) {
        try {
          doc.addImage(custSigImg, /jpe?g/i.test(custSigImg) ? 'JPEG' : 'PNG', M, lineY - 17, 46, 15);
        } catch (e) {
          // ignore bad signature data
        }
      }
      doc.setDrawColor(203, 213, 225).setLineWidth(0.3).line(M, lineY, M + 62, lineY);
      doc.setFont('helvetica', 'bold').setFontSize(8.4).setTextColor(15, 23, 42);
      doc.text(String(tpl.customerSignatureLabel || 'Customer Acceptance'), M, lineY + 4.5);
      doc.setFont('helvetica', 'normal').setFontSize(7.6).setTextColor(100, 116, 139);
      if (q.signature?.signedAt) {
        const dt = new Date(q.signature.signedAt);
        const stamp = Number.isNaN(dt.getTime()) ? '' : dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
        doc.text(`Signed by ${q.signature.signerName || q.customerName}${stamp ? ` · ${stamp}` : ''}`, M, lineY + 8.3);
      } else {
        doc.text('Signature & Date', M, lineY + 8.3);
      }
    }
    if (tpl.showSignatory) {
      if (authSigImg) {
        try {
          doc.addImage(authSigImg, /jpe?g/i.test(authSigImg) ? 'JPEG' : 'PNG', W - M - 46, lineY - 17, 46, 15);
        } catch (e) {
          // ignore bad signature data
        }
      }
      doc.setDrawColor(203, 213, 225).setLineWidth(0.3).line(W - M - 62, lineY, W - M, lineY);
      doc.setFont('helvetica', 'bold').setFontSize(8.4).setTextColor(15, 23, 42);
      doc.text(String(tpl.signatoryName || `For ${branding.appName || 'Showroom'}`), W - M, lineY + 4.5, { align: 'right' });
      doc.setFont('helvetica', 'normal').setFontSize(7.6).setTextColor(100, 116, 139);
      doc.text(String(tpl.signatoryLabel || 'Authorized Signatory'), W - M, lineY + 8.3, { align: 'right' });
    }
  }

  // ---- Footer across pages ----
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240).setLineWidth(0.2).line(M, H - 13, W - M, H - 13);
    if (settings.footerNote) {
      doc.setFont('helvetica', 'normal').setFontSize(8.2).setTextColor(100, 116, 139);
      doc.text(String(settings.footerNote).slice(0, 90), M, H - 8.5);
    }
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(148, 163, 184);
    doc.text(`${q.number}  |  Page ${p} of ${pages}`, W - M, H - 8.5, { align: 'right' });
  }
  return doc;
};

const logoDataCache = new Map();

const resolveLogoBranding = async (branding = {}) => {
  const src = typeof branding?.logoImage === 'string' ? branding.logoImage.trim() : '';
  if (!src || /^data:image\//i.test(src)) return branding;
  if (logoDataCache.has(src)) return { ...branding, logoImage: logoDataCache.get(src) };
  try {
    const res = await fetch(src);
    if (!res.ok) return branding;
    const blob = await res.blob();
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('read failed'));
      reader.readAsDataURL(blob);
    });
    if (/^data:image\/(png|jpe?g|webp)/i.test(dataUrl)) {
      logoDataCache.set(src, dataUrl);
      return { ...branding, logoImage: dataUrl };
    }
  } catch (e) {
    // ignore fetch failures; PDF still generates cleanly without logo
  }
  return branding;
};

export const downloadQuotationPdf = async (q, branding, settings) => {
  const resolvedBranding = await resolveLogoBranding(branding);
  buildQuotationPdf(q, resolvedBranding, settings).save(`${q.number}_${String(q.customerName || 'Quotation').replace(/[^A-Za-z0-9]+/g, '_')}.pdf`);
};

export const printQuotationPdf = async (q, branding, settings) => {
  const resolvedBranding = await resolveLogoBranding(branding);
  const doc = buildQuotationPdf(q, resolvedBranding, settings);
  doc.autoPrint();
  const url = doc.output('bloburl');
  window.open(url, '_blank');
};
