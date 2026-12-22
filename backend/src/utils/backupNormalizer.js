const crypto = require('crypto');
const mongoose = require('mongoose');

/**
 * Deterministic SHA-256 checksum for backup data integrity verification.
 * Never rejects legacy backups that do not carry a checksum.
 */
const computeBackupChecksum = (dataObj) => {
  try {
    return crypto
      .createHash('sha256')
      .update(JSON.stringify(dataObj || {}))
      .digest('hex');
  } catch (e) {
    return '';
  }
};

const safeObjectId = (val) => {
  if (!val) return null;
  if (val instanceof mongoose.Types.ObjectId) return val;
  const s = String(val).trim();
  return /^[0-9a-fA-F]{24}$/.test(s) ? new mongoose.Types.ObjectId(s) : null;
};

const toValidDate = (val, fallback = null) => {
  if (!val) return fallback;
  const d = val instanceof Date ? val : new Date(val);
  return Number.isNaN(d.getTime()) ? fallback : d;
};

/**
 * Checks whether a dynamic field key is safe for MongoDB dot-notation $set.
 */
const isSafeDataKey = (key) => {
  if (typeof key !== 'string' || !key) return false;
  if (key.startsWith('$') || key.includes('.') || key.includes('\0')) return false;
  if (key === '__proto__' || key === 'constructor' || key === 'prototype') return false;
  return true;
};

const firstArray = (...candidates) => {
  for (const c of candidates) {
    if (Array.isArray(c)) return c;
  }
  return undefined;
};

const firstObject = (...candidates) => {
  for (const c of candidates) {
    if (c && typeof c === 'object' && !Array.isArray(c)) return c;
  }
  return undefined;
};

/**
 * Detects which historical backup shape was uploaded so the server and UI can report it clearly.
 */
const detectBackupFormat = (payload) => {
  if (Array.isArray(payload)) return 'legacy-customers-array';
  if (!payload || typeof payload !== 'object') return 'unknown';
  if (payload.schemaVersion >= 2 && payload.data && typeof payload.data === 'object') return 'v2-full';
  if (payload.data && typeof payload.data === 'object') return 'v1-wrapped';
  if (
    Array.isArray(payload.customers) ||
    Array.isArray(payload.records) ||
    Array.isArray(payload.leads) ||
    payload.branding ||
    payload.formSchema ||
    payload.sequenceConfig ||
    Array.isArray(payload.lostSales) ||
    Array.isArray(payload.lost_sales) ||
    Array.isArray(payload.dailyKpis) ||
    Array.isArray(payload.dailyKPIs) ||
    Array.isArray(payload.quotations) ||
    Array.isArray(payload.referrers)
  ) {
    return 'legacy-flat';
  }
  return 'unknown';
};

/**
 * Normalizes a single customer record from ANY backup version (v2, v1, flat, or old basic export).
 * Preserves existing/legacy field names without stripping unknown dynamic fields.
 */
const normalizeCustomerRecord = (raw) => {
  if (!raw || typeof raw !== 'object') return null;

  const hasWrappedData = raw.data && typeof raw.data === 'object' && !(raw.data instanceof Date);
  const rawData = hasWrappedData
    ? (raw.data instanceof Map ? Object.fromEntries(raw.data) : { ...raw.data })
    : { ...raw };

  // Strip wrapper/internal metadata keys when reading flat legacy records
  if (!hasWrappedData) {
    for (const metaKey of ['_id', '__v', 'formVersion', 'createdBy', 'updatedBy', 'createdAt', 'updatedAt', 'auditLog']) {
      delete rawData[metaKey];
    }
  }

  // Fill standard aliases only when the canonical field is absent (never overwrite existing data)
  if (!rawData.customerName && typeof rawData.name === 'string' && rawData.name.trim()) {
    rawData.customerName = rawData.name.trim();
  }
  if (!rawData.phone && typeof rawData.mobile === 'string' && rawData.mobile.trim()) {
    rawData.phone = rawData.mobile.trim();
  }

  const candidateId = raw.customerId || raw.customer_id || rawData.customerId || rawData.customer_id || raw.id || '';
  const customerId = typeof candidateId === 'string' ? candidateId.trim() : (candidateId ? String(candidateId).trim() : '');

  // Ignore completely blank garbage objects
  const hasMeaningfulField = Boolean(
    customerId ||
    String(rawData.customerName || raw.customerName || raw.name || '').trim() ||
    String(rawData.phone || raw.phone || raw.mobile || '').trim()
  );
  if (!hasMeaningfulField) return null;

  // Filter safe dot-notation keys
  const cleanData = {};
  for (const [k, v] of Object.entries(rawData)) {
    if (isSafeDataKey(k) && v !== undefined) {
      cleanData[k] = v;
    }
  }

  return {
    customerId,
    formVersion: Number(raw.formVersion) > 0 ? Number(raw.formVersion) : 1,
    data: cleanData,
    status: raw.status || cleanData.status || 'Newly Contacted',
    notes: typeof raw.notes === 'string' ? raw.notes : (typeof cleanData.notes === 'string' ? cleanData.notes : ''),
    auditLog: Array.isArray(raw.auditLog) && raw.auditLog.length > 0 ? raw.auditLog : null,
    createdBy: raw.createdBy && typeof raw.createdBy === 'object' ? raw.createdBy : null,
    updatedBy: raw.updatedBy && typeof raw.updatedBy === 'object' ? raw.updatedBy : null,
    createdAt: toValidDate(raw.createdAt, null),
    updatedAt: toValidDate(raw.updatedAt, null),
  };
};

/**
 * Normalizes any supported backup JSON payload into a uniform structure.
 * Sections NOT present in the uploaded backup stay `undefined` so restore NEVER touches them.
 */
const normalizeBackupPayload = (payload) => {
  const format = detectBackupFormat(payload);
  if (format === 'unknown') {
    return { format, valid: false, error: 'Unrecognized backup format. Upload a CRM JSON backup or customer export file.' };
  }

  const rawData = Array.isArray(payload)
    ? { customers: payload }
    : (payload.data && typeof payload.data === 'object' ? payload.data : payload);

  const sequenceConfigs = firstArray(
    rawData.sequenceConfigs,
    rawData.sequences,
    rawData.sequenceConfig ? [rawData.sequenceConfig] : undefined,
    rawData.sequence ? [rawData.sequence] : undefined
  );

  const customerForms = firstArray(
    rawData.customerForms,
    rawData.forms,
    rawData.formSchema ? [rawData.formSchema] : undefined,
    rawData.customerForm ? [rawData.customerForm] : undefined
  );

  const brandingRaw = rawData.branding;
  const branding = brandingRaw
    ? (Array.isArray(brandingRaw) ? brandingRaw[0] : (typeof brandingRaw === 'object' ? brandingRaw : undefined))
    : undefined;

  const checksumValid =
    !Array.isArray(payload) && typeof payload.checksum === 'string' && payload.checksum.length > 0 && payload.data
      ? computeBackupChecksum(payload.data) === payload.checksum
      : null; // null = no checksum present (legacy backup)

  return {
    format,
    valid: true,
    checksumValid,
    schemaVersion: !Array.isArray(payload) ? (payload.schemaVersion || 1) : 0,
    sections: {
      customers: firstArray(rawData.customers, rawData.records, rawData.leads),
      lostSales: firstArray(rawData.lostSales, rawData.lost_sales),
      dailyKpis: firstArray(rawData.dailyKpis, rawData.dailyKPIs, rawData.kpis),
      customerForms,
      sequenceConfigs,
      branding,
      salesTargets: firstArray(rawData.salesTargets, rawData.targets),
      yearlyTargets: firstArray(rawData.yearlyTargets, rawData.yearly_targets),
      users: firstArray(rawData.users),
      referrers: firstArray(rawData.referrers),
      commissions: firstArray(rawData.commissions),
      payouts: firstArray(rawData.payouts),
      commissionSettings: firstObject(rawData.commissionSettings, rawData.commission_settings),
      catalogCategories: firstArray(rawData.catalogCategories, rawData.categories),
      catalogItems: firstArray(rawData.catalogItems, rawData.items),
      quotations: firstArray(rawData.quotations),
      quotationSettings: firstObject(rawData.quotationSettings, rawData.quotation_settings),
      aiReports: firstArray(rawData.aiReports, rawData.ai_reports, rawData.reports),
      whatsappTemplates: firstObject(
        rawData.whatsappTemplates,
        rawData.whatsapp_templates,
        !Array.isArray(payload) ? payload.whatsappTemplates : undefined
      ),
      aiSettings: firstObject(rawData.aiSettings, rawData.ai_settings),
    },
  };
};

module.exports = {
  computeBackupChecksum,
  detectBackupFormat,
  normalizeBackupPayload,
  normalizeCustomerRecord,
  safeObjectId,
  toValidDate,
  isSafeDataKey,
};
