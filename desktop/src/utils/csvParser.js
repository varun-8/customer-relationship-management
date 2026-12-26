/**
 * RFC-4180 compliant CSV parser handling quoted commas, escaped quotes, empty cells, and UTF-8 BOM.
 */
export const parseCsvLine = (line) => {
  const values = [];
  let current = '';
  let inQuotes = false;
  for (let j = 0; j < line.length; j += 1) {
    const ch = line[j];
    if (ch === '"') {
      if (inQuotes && line[j + 1] === '"') {
        current += '"';
        j += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      values.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  values.push(current.trim());
  return values;
};

export const parseCustomerCsvText = (text) => {
  const lines = String(text || '').split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return { error: 'CSV file is empty or does not contain header rows.', rows: [] };
  }

  const cleanedHeaderLine = lines[0].replace(/^\uFEFF/, '');
  const headers = parseCsvLine(cleanedHeaderLine).map((h) => h.toLowerCase());
  const rows = [];

  for (let i = 1; i < lines.length; i += 1) {
    const rawVals = parseCsvLine(lines[i]);
    if (rawVals.length === 0 || rawVals.every((v) => !v)) continue;

    const rowData = {};
    headers.forEach((h, idx) => {
      const val = rawVals[idx] || '';
      if (h.includes('name') || h.includes('customer')) {
        rowData.customerName = val;
      } else if (h.includes('phone') || h.includes('mobile') || h.includes('contact')) {
        rowData.phone = val;
      } else if (h.includes('type')) {
        rowData.customerType = val || 'Direct Client';
      } else if (h.includes('location') || h.includes('city') || h.includes('address')) {
        rowData.location = val;
      } else if (h.includes('quote') || h.includes('budget') || h.includes('value') || h.includes('amount')) {
        rowData.quotationValue = Number(val.replace(/[^0-9.]/g, '')) || 0;
      } else if (h.includes('sales') || h.includes('staff') || h.includes('executive')) {
        rowData.salesperson = val;
      } else if (h.includes('notes') || h.includes('discussion')) {
        rowData.notes = val;
      } else if (h.includes('category') || h.includes('product')) {
        rowData.productCategory = val;
      }
    });

    if (!rowData.customerName && rawVals[0]) rowData.customerName = rawVals[0];
    if (!rowData.phone && rawVals[1]) rowData.phone = rawVals[1];

    if (rowData.customerName || rowData.phone) {
      rows.push(rowData);
    }
  }

  if (rows.length === 0) {
    return { error: 'No valid customer rows could be extracted from this CSV file.', rows: [] };
  }
  return { error: '', rows };
};
