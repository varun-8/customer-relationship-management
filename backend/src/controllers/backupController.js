const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const crypto = require('crypto');
const { toDateString } = require('../utils/date');
const { sendServerError } = require('../utils/httpError');
const mongoose = require('mongoose');

// Mongoose Models
const Customer = require('../models/Customer');
const LostSale = require('../models/LostSale');
const DailyKPI = require('../models/DailyKPI');
const CustomerForm = require('../models/CustomerForm');
const Sequence = require('../models/Sequence');
const Branding = require('../models/Branding');
const User = require('../models/User');
const SalesTarget = require('../models/SalesTarget');
const YearlyTarget = require('../models/YearlyTarget');
const Referrer = require('../models/Referrer');
const Commission = require('../models/Commission');
const Payout = require('../models/Payout');
const SystemSetting = require('../models/SystemSetting');
const CatalogCategory = require('../models/CatalogCategory');
const CatalogItem = require('../models/CatalogItem');
const Quotation = require('../models/Quotation');
const AiReport = require('../models/AiReport');
const { SETTINGS_KEY: QUOTATION_SETTINGS_KEY } = require('../utils/quotation');
const { SETTINGS_KEY: COMMISSION_SETTINGS_KEY } = require('../utils/commission');
const { generateNextId } = require('../utils/idGenerator');
const {
  computeBackupChecksum,
  normalizeBackupPayload,
  normalizeCustomerRecord,
  safeObjectId,
  toValidDate,
} = require('../utils/backupNormalizer');

const WHATSAPP_TEMPLATES_KEY = 'whatsapp_status_templates';
const NON_SECRET_AI_KEYS = ['aiProvider', 'geminiModel', 'openaiModel'];

// Default Backup Directory (Configurable by User)
const DEFAULT_BACKUP_DIR = process.env.VASANTHAM_BACKUP_DIR || path.join(process.env.USERPROFILE || 'C:\\', 'Vasantham_CRM_Backups');
const MAX_BACKUPS_RETAINED = 30;

// User AppData directory for persistent runtime config
const USER_DATA_DIR = process.env.APPDATA
  ? path.join(process.env.APPDATA, 'vasantham-crm-desktop')
  : path.join(process.env.USERPROFILE || 'C:\\', 'Vasantham_CRM_Data');

if (!fs.existsSync(USER_DATA_DIR)) {
  try { fs.mkdirSync(USER_DATA_DIR, { recursive: true }); } catch (e) {}
}

const CONFIG_FILE_PATH = process.env.BACKUP_CONFIG_PATH || path.join(USER_DATA_DIR, 'backup_config.json');

const getBackupConfig = () => {
  try {
    if (fs.existsSync(CONFIG_FILE_PATH)) {
      const raw = fs.readFileSync(CONFIG_FILE_PATH, 'utf8');
      return JSON.parse(raw);
    }
  } catch (e) {
    console.warn('Could not read backup_config.json, using defaults:', e.message);
  }
  return {
    backupDir: DEFAULT_BACKUP_DIR,
    mirrorDir: '',
    maxRetained: MAX_BACKUPS_RETAINED,
    lastAutoBackupDate: null,
    lastMirrorDate: null,
    lastMirrorError: '',
  };
};

const saveBackupConfig = (config) => {
  try {
    writeFileAtomic(CONFIG_FILE_PATH, JSON.stringify(config, null, 2));
  } catch (e) {
    console.error('Failed to save backup_config.json:', e);
  }
};

/**
 * Atomic file write (writes to a temp file first, then renames into place)
 * so a sudden shutdown or disk error never corrupts an existing backup file.
 */
const writeFileAtomic = (targetPath, content) => {
  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${targetPath}.tmp-${process.pid}-${Date.now()}`;
  try {
    fs.writeFileSync(tmpPath, content, 'utf8');
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch (e) {}
    throw err;
  }
};

const copyFileAtomic = (srcPath, destPath) => {
  const dir = path.dirname(destPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${destPath}.tmp-${process.pid}-${Date.now()}`;
  try {
    fs.copyFileSync(srcPath, tmpPath);
    fs.renameSync(tmpPath, destPath);
  } catch (err) {
    try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch (e) {}
    throw err;
  }
};

/**
 * Ensures backup directory exists and cleans up backups exceeding MAX_BACKUPS_RETAINED (30)
 */
const enforceRetentionPolicy = (targetDir, maxRetained = MAX_BACKUPS_RETAINED) => {
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
    return [];
  }

  const files = fs.readdirSync(targetDir)
    .filter((file) => file.startsWith('Vasantham_AutoBackup_') && file.endsWith('.json'))
    .map((file) => {
      const filePath = path.join(targetDir, file);
      const stat = fs.statSync(filePath);
      return {
        name: file,
        path: filePath,
        size: stat.size,
        mtime: stat.mtimeMs,
        createdAt: stat.birthtime || stat.mtime,
      };
    })
    .sort((a, b) => b.mtime - a.mtime); // Most recent first

  // If count exceeds maxRetained (30), delete older files
  if (files.length > maxRetained) {
    const toDelete = files.slice(maxRetained);
    toDelete.forEach((f) => {
      try {
        fs.unlinkSync(f.path);
        console.log(`[Backup Retention] Deleted old backup exceeding ${maxRetained} limit: ${f.name}`);
      } catch (err) {
        console.error(`[Backup Retention] Failed to delete file ${f.name}:`, err);
      }
    });
  }

  return files.slice(0, maxRetained);
};

/** Extracts the largest numeric suffix from an array of ID strings. */
const maxNumericSuffix = (ids) =>
  ids.reduce((max, id) => {
    const match = String(id || '').match(/(\d+)(?!.*\d)/);
    const num = match ? parseInt(match[1], 10) : 0;
    return Number.isFinite(num) && num > max ? num : max;
  }, 0);

/**
 * Everything needed to rebuild the CRM.
 * Passwords, passwordVersion, and AI API keys are deliberately excluded for security.
 * Ephemeral LAN session records (ConnectedDevice) are intentionally excluded.
 */
const buildBackupPayload = async (backupType, dateStr = toDateString(new Date())) => {
  const [
    rawCustomers,
    lostSales,
    dailyKpis,
    customerForms,
    sequenceConfigs,
    branding,
    users,
    salesTargets,
    yearlyTargets,
    referrers,
    commissions,
    payouts,
    commissionSetting,
    catalogCategories,
    catalogItems,
    quotations,
    quotationSetting,
    aiReports,
    whatsappSetting,
    aiSettingDocs,
  ] = await Promise.all([
    Customer.find({}).lean({ rawBackup: true }),
    LostSale.find({}).lean(),
    DailyKPI.find({}).lean(),
    CustomerForm.find({}).lean(),
    Sequence.find({}).lean(),
    Branding.find({}).lean(),
    User.find({}, '-password -passwordVersion').lean(),
    SalesTarget.find({}).lean(),
    YearlyTarget.find({}).lean(),
    Referrer.find({}).lean(),
    Commission.find({}).lean(),
    Payout.find({}).lean(),
    SystemSetting.findOne({ key: COMMISSION_SETTINGS_KEY }).lean(),
    CatalogCategory.find({}).lean(),
    CatalogItem.find({}).lean(),
    Quotation.find({}).lean(),
    SystemSetting.findOne({ key: QUOTATION_SETTINGS_KEY }).lean(),
    AiReport.find({}).lean(),
    SystemSetting.findOne({ key: WHATSAPP_TEMPLATES_KEY }).lean(),
    SystemSetting.find({ key: { $in: NON_SECRET_AI_KEYS } }).lean(),
  ]);

  const customers = rawCustomers.map((c) => ({
    ...c,
    data: c.data instanceof Map ? Object.fromEntries(c.data) : c.data || {},
  }));

  const aiSettings = {};
  for (const doc of aiSettingDocs || []) {
    if (NON_SECRET_AI_KEYS.includes(doc.key) && doc.value !== undefined) {
      aiSettings[doc.key] = doc.value;
    }
  }

  const data = {
    customers,
    lostSales,
    dailyKpis,
    customerForms,
    sequenceConfigs,
    branding,
    salesTargets,
    yearlyTargets,
    users,
    referrers,
    commissions,
    payouts,
    commissionSettings: commissionSetting?.value || null,
    catalogCategories,
    catalogItems,
    quotations,
    quotationSettings: quotationSetting?.value || null,
    aiReports,
    whatsappTemplates: whatsappSetting?.value || null,
    aiSettings: Object.keys(aiSettings).length > 0 ? aiSettings : null,
  };

  return {
    app: 'Vasantham Tiles & Sanitary Wares CRM',
    version: '2.0.0',
    schemaVersion: 2,
    backupType,
    createdAt: new Date().toISOString(),
    dateStr,
    checksum: computeBackupChecksum(data),
    counts: {
      customers: customers.length,
      lostSales: lostSales.length,
      dailyKpis: dailyKpis.length,
      customerForms: customerForms.length,
      salesTargets: salesTargets.length,
      yearlyTargets: yearlyTargets.length,
      users: users.length,
      referrers: referrers.length,
      commissions: commissions.length,
      payouts: payouts.length,
      catalogCategories: catalogCategories.length,
      catalogItems: catalogItems.length,
      quotations: quotations.length,
      aiReports: aiReports.length,
      whatsappTemplates: whatsappSetting?.value ? Object.keys(whatsappSetting.value).length : 0,
    },
    data,
  };
};

/**
 * GET /api/backup/export
 * The complete backup as a download (every persistent collection, no passwords or API keys).
 */
exports.exportBackup = async (req, res) => {
  try {
    res.json({ success: true, data: await buildBackupPayload('Manual Export') });
  } catch (error) {
    console.error('Error exporting backup:', error);
    return sendServerError(res, error, 'backupController', 'Backup operation failed. Please check permissions and try again.');
  }
};

/**
 * Daily backup that does not depend on anyone opening the desktop screens. Runs at most once a day and never
 * saves an empty database (which would push good backups out of the "last 30" window).
 */
exports.runDailyBackupIfDue = async () => {
  if (process.env.DISABLE_AUTO_BACKUP === '1' || mongoose.connection.readyState !== 1) return null;
  if (getBackupConfig().lastAutoBackupDate === toDateString(new Date())) return null;
  if ((await Customer.estimatedDocumentCount()) === 0) return null;

  let result = null;
  await exports.runFullBackup(
    { body: { force: false } },
    {
      status() { return this; },
      json(payload) { result = payload; return this; },
    }
  );
  return result;
};

/**
 * GET /api/backup/config
 * Retrieves backup configuration, directory path, last backup date, and file list
 */
exports.getBackupConfigInfo = async (req, res) => {
  try {
    const config = getBackupConfig();
    const activeDir = config.backupDir || DEFAULT_BACKUP_DIR;
    const mirrorDir = typeof config.mirrorDir === 'string' ? config.mirrorDir.trim() : '';
    const backupFiles = enforceRetentionPolicy(activeDir, config.maxRetained || MAX_BACKUPS_RETAINED);

    let mirrorAccessible = false;
    if (mirrorDir) {
      try {
        mirrorAccessible = fs.existsSync(mirrorDir);
      } catch (e) {
        mirrorAccessible = false;
      }
    }

    res.json({
      success: true,
      data: {
        backupDir: activeDir,
        mirrorDir,
        mirrorActive: Boolean(mirrorDir && mirrorAccessible),
        lastMirrorDate: config.lastMirrorDate || null,
        lastMirrorError: config.lastMirrorError || '',
        maxRetained: config.maxRetained || MAX_BACKUPS_RETAINED,
        lastAutoBackupDate: config.lastAutoBackupDate,
        totalBackupsCount: backupFiles.length,
        backups: backupFiles.map((b) => ({
          name: b.name,
          sizeFormatted: `${(b.size / 1024).toFixed(1)} KB`,
          createdAt: b.createdAt,
        })),
      },
    });
  } catch (error) {
    console.error('Error fetching backup config:', error);
    return sendServerError(res, error, 'backupController', 'Backup operation failed. Please check permissions and try again.');
  }
};

/**
 * POST /api/backup/config
 * Updates custom backup directory path
 */
exports.updateBackupConfig = async (req, res) => {
  try {
    const { backupDir, mirrorDir } = req.body;
    const config = getBackupConfig();

    const verifyWritableDir = (raw) => {
      const resolved = path.resolve(raw.trim());
      if (!fs.existsSync(resolved)) {
        fs.mkdirSync(resolved, { recursive: true });
      }
      const testFile = path.join(resolved, '.write_test');
      fs.writeFileSync(testFile, 'ok', 'utf8');
      fs.unlinkSync(testFile);
      return resolved;
    };

    if (backupDir !== undefined) {
      if (typeof backupDir !== 'string' || !backupDir.trim()) {
        return res.status(400).json({ success: false, message: 'Valid backup storage path is required' });
      }
      const trimmedPath = verifyWritableDir(backupDir);
      config.backupDir = trimmedPath;
      enforceRetentionPolicy(trimmedPath, config.maxRetained || MAX_BACKUPS_RETAINED);
    }

    if (mirrorDir !== undefined) {
      if (typeof mirrorDir !== 'string' || !mirrorDir.trim()) {
        config.mirrorDir = '';
        config.lastMirrorError = '';
      } else {
        const trimmedMirror = verifyWritableDir(mirrorDir);
        if (path.resolve(config.backupDir || DEFAULT_BACKUP_DIR) === trimmedMirror) {
          return res.status(400).json({ success: false, message: 'Secondary mirror folder must be different from the primary backup folder.' });
        }
        config.mirrorDir = trimmedMirror;
        config.lastMirrorError = '';
      }
    }

    saveBackupConfig(config);

    res.json({
      success: true,
      message: 'Backup storage settings updated successfully.',
      data: config,
    });
  } catch (error) {
    console.error('Error updating backup config:', error);
    return sendServerError(res, error, 'updateBackupConfig', 'Cannot access the selected backup directory. Check the folder path and permissions.');
  }
};

/**
 * POST /api/backup/open-folder
 * Opens configured backup directory in Windows File Explorer
 */
exports.openBackupFolder = async (req, res) => {
  try {
    const config = getBackupConfig();
    const activeDir = config.backupDir || DEFAULT_BACKUP_DIR;

    if (!fs.existsSync(activeDir)) {
      fs.mkdirSync(activeDir, { recursive: true });
    }

    const isWindows = process.platform === 'win32';
    const isMac = process.platform === 'darwin';
    const cmd = isWindows
      ? `explorer "${activeDir}"`
      : (isMac ? `open "${activeDir}"` : `xdg-open "${activeDir}"`);

    exec(cmd, (err) => {
      if (err) console.warn('Could not launch file manager:', err.message);
    });

    res.json({
      success: true,
      message: `Opened backup directory in file manager: ${activeDir}`,
      directory: activeDir,
    });
  } catch (error) {
    console.error('Error opening backup directory:', error);
    return sendServerError(res, error, 'backupController', 'Backup operation failed. Please check permissions and try again.');
  }
};

/**
 * POST /api/backup/run
 * Performs full database backup (all persistent CRM collections) efficiently as compact JSON
 * with atomic temp-file write + rename. Only runs once per day unless force=true is passed.
 */
exports.runFullBackup = async (req, res) => {
  try {
    const force = req.body.force === true;
    const config = getBackupConfig();
    const activeDir = config.backupDir || DEFAULT_BACKUP_DIR;

    const todayStr = toDateString(new Date());

    // Check if backup already performed today (unless forced)
    if (!force && config.lastAutoBackupDate === todayStr) {
      return res.json({
        success: true,
        alreadyRanToday: true,
        message: 'Daily auto-backup already completed today.',
        lastAutoBackupDate: config.lastAutoBackupDate,
      });
    }

    // Ensure directory exists
    if (!fs.existsSync(activeDir)) {
      fs.mkdirSync(activeDir, { recursive: true });
    }

    const now = new Date();
    const timestampStr = `${todayStr}_${String(now.getHours()).padStart(2, '0')}-${String(now.getMinutes()).padStart(2, '0')}-${String(now.getSeconds()).padStart(2, '0')}`;
    const fileName = `Vasantham_AutoBackup_${timestampStr}.json`;
    const fullPath = path.join(activeDir, fileName);

    const backupPayload = await buildBackupPayload(force ? 'Manual Backup' : 'Daily Auto-Backup', todayStr);

    // Compact JSON + atomic write (smaller disk footprint, faster on low-end PCs, crash-safe)
    const serialized = JSON.stringify(backupPayload);
    writeFileAtomic(fullPath, serialized);

    // Optional off-PC secondary mirror copy (OneDrive, Google Drive, USB, LAN share)
    let mirroredTo = null;
    if (config.mirrorDir && typeof config.mirrorDir === 'string' && config.mirrorDir.trim()) {
      try {
        const mDir = path.resolve(config.mirrorDir.trim());
        if (!fs.existsSync(mDir)) fs.mkdirSync(mDir, { recursive: true });
        const mirrorPath = path.join(mDir, fileName);
        copyFileAtomic(fullPath, mirrorPath);
        enforceRetentionPolicy(mDir, config.maxRetained || MAX_BACKUPS_RETAINED);
        config.lastMirrorDate = todayStr;
        config.lastMirrorError = '';
        mirroredTo = mirrorPath;
      } catch (mirrorErr) {
        console.warn('[Backup Mirror] Secondary copy failed:', mirrorErr.message);
        config.lastMirrorError = mirrorErr.message || 'Mirror write failed';
      }
    }

    // Update config with last backup date
    config.lastAutoBackupDate = todayStr;
    saveBackupConfig(config);

    // Enforce retention policy (keep max 30)
    const remainingBackups = enforceRetentionPolicy(activeDir, config.maxRetained || MAX_BACKUPS_RETAINED);

    res.json({
      success: true,
      alreadyRanToday: false,
      message: mirroredTo
        ? `Full backup saved locally & mirrored to ${config.mirrorDir}`
        : `Full database auto-backup completed successfully! Saved to ${fileName}`,
      fileName,
      filePath: fullPath,
      mirroredTo,
      sizeBytes: Buffer.byteLength(serialized, 'utf8'),
      schemaVersion: backupPayload.schemaVersion,
      checksum: backupPayload.checksum,
      createdAt: now.toISOString(),
      counts: backupPayload.counts,
      totalBackupsRetained: remainingBackups.length,
    });
  } catch (error) {
    console.error('Error running auto backup:', error);
    return sendServerError(res, error, 'backupController', 'Backup operation failed. Please check permissions and try again.');
  }
};

/**
 * POST /api/backup/restore
 * Restores CRM database from uploaded/provided JSON backup.
 * Fully backward-compatible: accepts v2 backups, v1 backups, flat legacy exports,
 * and old basic customer arrays — WITHOUT wiping newer collections or fields that
 * are absent from the older backup.
 */
exports.restoreBackup = async (req, res) => {
  try {
    const payload = req.body?.backupData !== undefined ? req.body.backupData : req.body;
    const normalized = normalizeBackupPayload(payload);
    if (!normalized.valid) {
      return res.status(400).json({ success: false, message: normalized.error });
    }

    const { sections, format, checksumValid } = normalized;
    const warnings = [];
    if (checksumValid === false) {
      warnings.push('Backup checksum did not match (the file may have been edited manually). Compatible records were still restored.');
    }

    let restoredCustomers = 0;
    let generatedCustomerIds = 0;
    let maxIdVal = 0;

    // 1. Restore Customers non-destructively (dot-notation $set keeps newer fields on existing docs intact)
    if (Array.isArray(sections.customers) && sections.customers.length > 0) {
      const normalizedRows = sections.customers.map(normalizeCustomerRecord).filter(Boolean);
      const hasMissingIds = normalizedRows.some((r) => !r.customerId);
      if (hasMissingIds) {
        const existingIds = (await Customer.find({}, 'customerId').lean()).map((c) => c.customerId);
        const batchIds = normalizedRows.map((r) => r.customerId).filter(Boolean);
        const floor = maxNumericSuffix([...existingIds, ...batchIds]);
        if (floor > 0) {
          await Sequence.findOneAndUpdate({ key: 'customer_id' }, { $max: { currentValue: floor } }, { upsert: true });
        }
      }

      const ops = [];
      for (const norm of normalizedRows) {
        let customerId = norm.customerId;
        if (!customerId) {
          const seq = await generateNextId('customer_id');
          customerId = seq.id;
          generatedCustomerIds += 1;
        }

        const num = maxNumericSuffix([customerId]);
        if (num > maxIdVal) maxIdVal = num;

        const setFields = {
          customerId,
          formVersion: norm.formVersion,
          status: norm.status,
          notes: norm.notes || 'Restored from Backup',
        };
        if (norm.updatedBy) setFields.updatedBy = norm.updatedBy;
        if (norm.updatedAt) setFields.updatedAt = norm.updatedAt;
        if (norm.auditLog) setFields.auditLog = norm.auditLog;

        const dataEntries = Object.entries(norm.data);
        for (const [k, v] of dataEntries) {
          setFields[`data.${k}`] = v;
        }

        const setOnInsert = {
          createdAt: norm.createdAt || new Date(),
          createdBy: norm.createdBy || { name: 'System Restore' },
        };
        if (!norm.updatedAt) setOnInsert.updatedAt = new Date();
        if (!norm.auditLog) setOnInsert.auditLog = [];
        if (dataEntries.length === 0) setOnInsert.data = {};

        ops.push({
          updateOne: {
            filter: { customerId },
            update: { $set: setFields, $setOnInsert: setOnInsert },
            upsert: true,
          },
        });
      }

      if (ops.length > 0) {
        const result = await Customer.bulkWrite(ops, { ordered: false });
        restoredCustomers = (result.upsertedCount || 0) + (result.modifiedCount || 0) + (result.matchedCount || 0);
      }
    }

    // Build customerId -> MongoDB _id map for re-linking LostSale, Quotation, and Commission references
    const allCustomersRef = await Customer.find({}, '_id customerId').lean();
    const customerIdMap = new Map();
    const dbCustomerIds = [];
    for (const c of allCustomersRef) {
      if (c.customerId) {
        customerIdMap.set(c.customerId, c._id);
        dbCustomerIds.push(c.customerId);
      }
    }
    const safeMaxCustomerNum = Math.max(maxIdVal, maxNumericSuffix(dbCustomerIds));

    // 2. Restore Sequence configurations WITHOUT ever lowering currentValue below existing records
    if (Array.isArray(sections.sequenceConfigs) && sections.sequenceConfigs.length > 0) {
      for (const seq of sections.sequenceConfigs) {
        if (!seq || !seq.key) continue;
        const seqCopy = { ...seq };
        const incomingVal = Number(seqCopy.currentValue) || 0;
        delete seqCopy._id;
        delete seqCopy.__v;
        delete seqCopy.currentValue;
        delete seqCopy.key;

        const update = { $max: { currentValue: seq.key === 'customer_id' ? Math.max(incomingVal, safeMaxCustomerNum) : incomingVal } };
        if (Object.keys(seqCopy).length > 0) {
          update.$set = seqCopy;
        }
        await Sequence.findOneAndUpdate({ key: seq.key }, update, { upsert: true });
      }
    }
    if (safeMaxCustomerNum > 0) {
      await Sequence.findOneAndUpdate(
        { key: 'customer_id' },
        { $max: { currentValue: safeMaxCustomerNum } },
        { upsert: true }
      );
    }

    // 3. Restore Branding if provided
    let restoredBranding = false;
    if (sections.branding && typeof sections.branding === 'object') {
      const bObj = { ...sections.branding };
      delete bObj._id;
      delete bObj.__v;
      if (Object.keys(bObj).length > 0) {
        await Branding.findOneAndUpdate({}, { $set: bObj }, { upsert: true });
        restoredBranding = true;
      }
    }

    // 4. Restore Lost Sales (safe ObjectId / composite filter + re-linked customerRef)
    let restoredLostSales = 0;
    if (Array.isArray(sections.lostSales) && sections.lostSales.length > 0) {
      const lsOps = [];
      let skippedLost = 0;
      for (const ls of sections.lostSales) {
        if (!ls || typeof ls !== 'object') continue;
        const copy = { ...ls };
        const oid = safeObjectId(copy._id);
        delete copy._id;
        delete copy.__v;

        if (!copy.customerName && !copy.customerId) {
          skippedLost += 1;
          continue;
        }
        if (copy.customerId && customerIdMap.has(copy.customerId)) {
          copy.customerRef = customerIdMap.get(copy.customerId);
        } else if (copy.customerRef && !safeObjectId(copy.customerRef)) {
          delete copy.customerRef;
        }
        if (copy.date) copy.date = toValidDate(copy.date, new Date());
        if (copy.winBackDate) copy.winBackDate = toValidDate(copy.winBackDate, undefined);
        if (!copy.dateString) copy.dateString = toDateString(copy.date || new Date());
        if (!copy.salesperson) copy.salesperson = 'Unassigned';
        if (!copy.lostReason) copy.lostReason = 'Unspecified';
        if (copy.quoteValue === undefined || copy.quoteValue === null) copy.quoteValue = 0;

        const filter = oid
          ? { _id: oid }
          : (copy.customerId
            ? { customerId: copy.customerId, dateString: copy.dateString }
            : { customerName: copy.customerName, dateString: copy.dateString, quoteValue: Number(copy.quoteValue) || 0 });

        lsOps.push({
          updateOne: {
            filter,
            update: { $set: copy },
            upsert: true,
          },
        });
      }
      if (lsOps.length > 0) {
        await LostSale.bulkWrite(lsOps, { ordered: false });
        restoredLostSales = lsOps.length;
      }
      if (skippedLost > 0) warnings.push(`Skipped ${skippedLost} incomplete lost sale record(s).`);
    }

    // 5. Restore the product catalog, quotation settings and quotations (with re-linked refs + sequence sync)
    const restoredQuotes = { catalogCategories: 0, catalogItems: 0, quotations: 0 };
    if (Array.isArray(sections.catalogCategories) && sections.catalogCategories.length > 0) {
      const catIdMap = new Map();
      for (const cat of sections.catalogCategories) {
        if (!cat || !cat.name) continue;
        const copy = { ...cat };
        const oldId = String(copy._id || '');
        delete copy._id;
        delete copy.__v;
        copy.nameKey = String(copy.nameKey || copy.name).toLowerCase();
        try {
          const saved = await CatalogCategory.findOneAndUpdate({ nameKey: copy.nameKey }, { $set: copy }, { upsert: true, new: true });
          if (oldId) catIdMap.set(oldId, saved._id);
          restoredQuotes.catalogCategories += 1;
        } catch (e) {
          warnings.push(`Skipped catalog category "${copy.name}": ${e.message}`);
        }
      }
      if (restoredQuotes.catalogCategories > 0) {
        await SystemSetting.updateOne({ key: 'catalog_seeded' }, { $set: { value: true } }, { upsert: true });
      }

      if (Array.isArray(sections.catalogItems) && sections.catalogItems.length > 0) {
        const existingCats = await CatalogCategory.find({}, '_id nameKey').lean();
        const existingCatIds = new Set(existingCats.map((c) => String(c._id)));
        const existingCatByName = new Map(existingCats.map((c) => [c.nameKey, c._id]));
        for (const it of sections.catalogItems) {
          if (!it || !it.name) continue;
          const copy = { ...it };
          delete copy._id;
          delete copy.__v;
          const mappedId = catIdMap.get(String(copy.category))
            || (existingCatIds.has(String(copy.category)) ? safeObjectId(copy.category) : null)
            || (copy.categoryName ? existingCatByName.get(String(copy.categoryName).toLowerCase()) : null);
          if (!mappedId) {
            warnings.push(`Skipped catalog item "${copy.name}" (missing category).`);
            continue;
          }
          copy.category = mappedId;
          try {
            await CatalogItem.findOneAndUpdate(
              { category: mappedId, name: copy.name, size: copy.size || '' },
              { $set: copy },
              { upsert: true }
            );
            restoredQuotes.catalogItems += 1;
          } catch (e) {
            warnings.push(`Skipped catalog item "${copy.name}": ${e.message}`);
          }
        }
      }
    } else if (Array.isArray(sections.catalogItems) && sections.catalogItems.length > 0) {
      // Partial backup containing items without categories: match against existing categories
      const existingCats = await CatalogCategory.find({}, '_id nameKey').lean();
      const existingCatIds = new Set(existingCats.map((c) => String(c._id)));
      const existingCatByName = new Map(existingCats.map((c) => [c.nameKey, c._id]));
      for (const it of sections.catalogItems) {
        if (!it || !it.name) continue;
        const copy = { ...it };
        delete copy._id;
        delete copy.__v;
        const mappedId = (existingCatIds.has(String(copy.category)) ? safeObjectId(copy.category) : null)
          || (copy.categoryName ? existingCatByName.get(String(copy.categoryName).toLowerCase()) : null);
        if (!mappedId) continue;
        copy.category = mappedId;
        await CatalogItem.findOneAndUpdate(
          { category: mappedId, name: copy.name, size: copy.size || '' },
          { $set: copy },
          { upsert: true }
        );
        restoredQuotes.catalogItems += 1;
      }
    }

    if (sections.quotationSettings && typeof sections.quotationSettings === 'object') {
      await SystemSetting.updateOne({ key: QUOTATION_SETTINGS_KEY }, { $set: { value: sections.quotationSettings } }, { upsert: true });
    }

    if (Array.isArray(sections.quotations) && sections.quotations.length > 0) {
      const quoteIdMap = new Map();
      const revisionLinks = [];
      for (const q of sections.quotations) {
        if (!q || !q.number) continue;
        const copy = { ...q };
        const oldId = copy._id ? String(copy._id) : '';
        const oldParent = copy.parentQuotationId ? String(copy.parentQuotationId) : '';
        const oldSuperseded = copy.supersededBy ? String(copy.supersededBy) : '';
        delete copy._id;
        delete copy.__v;
        delete copy.parentQuotationId;
        delete copy.supersededBy;
        if (copy.customerId && customerIdMap.has(copy.customerId)) {
          copy.customerRef = customerIdMap.get(copy.customerId);
        } else if (copy.customerRef && !safeObjectId(copy.customerRef)) {
          delete copy.customerRef;
        }
        try {
          const saved = await Quotation.findOneAndUpdate({ number: copy.number }, { $set: copy }, { upsert: true, new: true });
          if (oldId) quoteIdMap.set(oldId, saved._id);
          if (oldParent || oldSuperseded) revisionLinks.push({ id: saved._id, oldParent, oldSuperseded });
          restoredQuotes.quotations += 1;
        } catch (e) {
          warnings.push(`Skipped quotation "${copy.number}": ${e.message}`);
        }
      }
      // Remap revision thread references after all quotations exist
      for (const link of revisionLinks) {
        const patch = {};
        if (link.oldParent && quoteIdMap.has(link.oldParent)) patch.parentQuotationId = quoteIdMap.get(link.oldParent);
        if (link.oldSuperseded && quoteIdMap.has(link.oldSuperseded)) patch.supersededBy = quoteIdMap.get(link.oldSuperseded);
        if (Object.keys(patch).length > 0) {
          await Quotation.updateOne({ _id: link.id }, { $set: patch });
        }
      }
      // Sync quotation_no sequence counter strictly upward ($max) so new quotes never collide
      const allQuoteNums = await Quotation.find({}, 'baseNumber number').lean();
      const maxQuoteNum = maxNumericSuffix(
        allQuoteNums.map((x) => {
          const base = String(x.baseNumber || x.number || '').replace(/-R\d+$/i, '');
          return base;
        })
      );
      if (maxQuoteNum > 0) {
        await Sequence.findOneAndUpdate(
          { key: 'quotation_no' },
          { $max: { currentValue: maxQuoteNum } },
          { upsert: true }
        );
      }
    }

    // 6. Restore Customer Forms if provided
    let restoredForms = 0;
    if (Array.isArray(sections.customerForms) && sections.customerForms.length > 0) {
      for (const form of sections.customerForms) {
        if (!form || typeof form !== 'object') continue;
        const fCopy = { ...form };
        delete fCopy._id;
        delete fCopy.__v;
        if (fCopy.version) {
          await CustomerForm.findOneAndUpdate({ version: fCopy.version }, { $set: fCopy }, { upsert: true });
          restoredForms += 1;
        }
      }
    }

    // 7. Restore Monthly Sales Targets & Yearly Targets if provided
    let restoredTargets = 0;
    if (Array.isArray(sections.salesTargets) && sections.salesTargets.length > 0) {
      for (const target of sections.salesTargets) {
        if (!target || !target.month) continue;
        const tCopy = { ...target };
        delete tCopy._id;
        delete tCopy.__v;
        await SalesTarget.findOneAndUpdate({ month: tCopy.month }, { $set: tCopy }, { upsert: true });
        restoredTargets += 1;
      }
    }

    let restoredYearlyTargets = 0;
    if (Array.isArray(sections.yearlyTargets) && sections.yearlyTargets.length > 0) {
      for (const yt of sections.yearlyTargets) {
        if (!yt || !yt.year) continue;
        const yCopy = { ...yt };
        delete yCopy._id;
        delete yCopy.__v;
        await YearlyTarget.findOneAndUpdate({ year: String(yCopy.year) }, { $set: yCopy }, { upsert: true });
        restoredYearlyTargets += 1;
      }
    }

    // 8. Restore daily KPI history (one entry per person per day)
    let restoredKpis = 0;
    const kpiOps = (Array.isArray(sections.dailyKpis) ? sections.dailyKpis : [])
      .filter((k) => k && k.dateString && k.staffName)
      .map((k) => {
        const copy = { ...k };
        delete copy._id;
        delete copy.__v;
        if (copy.date) copy.date = toValidDate(copy.date, new Date());
        return {
          updateOne: {
            filter: { dateString: copy.dateString, staffName: copy.staffName },
            update: { $set: copy },
            upsert: true,
          },
        };
      });
    if (kpiOps.length > 0) {
      await DailyKPI.bulkWrite(kpiOps, { ordered: false });
      restoredKpis = kpiOps.length;
    }

    // 8b. Referrers, their commission and payments (re-linked by customerId + $max sequence sync)
    const restoredReferral = { referrers: 0, commissions: 0, payouts: 0 };
    for (const r of Array.isArray(sections.referrers) ? sections.referrers : []) {
      if (!r || !r.code || !r.phoneKey) continue;
      const copy = { ...r };
      delete copy._id;
      delete copy.__v;
      try {
        await Referrer.findOneAndUpdate({ code: copy.code }, { $set: copy }, { upsert: true });
        restoredReferral.referrers += 1;
      } catch (e) {
        warnings.push(`Skipped referrer ${copy.code}: ${e.message}`);
      }
    }
    if (restoredReferral.referrers > 0) {
      const maxRef = maxNumericSuffix((await Referrer.find({}, 'code').lean()).map((r) => r.code));
      await Sequence.updateOne(
        { key: 'referrer_id' },
        {
          $max: { currentValue: maxRef },
          $setOnInsert: { prefix: 'REF-', padding: 4, startValue: 1, step: 1, description: 'Referrer code counter' },
        },
        { upsert: true }
      );
    }
    for (const c of Array.isArray(sections.commissions) ? sections.commissions : []) {
      if (!c || !c.customerId || !c.referrerCode) continue;
      const ref = customerIdMap.get(c.customerId) || safeObjectId(c.customerRef);
      if (!ref) continue;
      const copy = { ...c, customerRef: ref };
      delete copy._id;
      delete copy.__v;
      try {
        await Commission.findOneAndUpdate({ customerRef: ref }, { $set: copy }, { upsert: true });
        restoredReferral.commissions += 1;
      } catch (e) {
        warnings.push(`Skipped commission for ${c.customerId}: ${e.message}`);
      }
    }
    for (const p of Array.isArray(sections.payouts) ? sections.payouts : []) {
      if (!p || !p._id || !p.referrerCode) continue;
      const oid = safeObjectId(p._id);
      if (!oid) continue;
      const copy = { ...p };
      delete copy._id;
      delete copy.__v;
      try {
        await Payout.findOneAndUpdate({ _id: oid }, { $set: copy }, { upsert: true });
        restoredReferral.payouts += 1;
      } catch (e) {
        warnings.push(`Skipped payout ${p._id}: ${e.message}`);
      }
    }
    if (sections.commissionSettings && typeof sections.commissionSettings === 'object') {
      await SystemSetting.findOneAndUpdate({ key: COMMISSION_SETTINGS_KEY }, { $set: { value: sections.commissionSettings } }, { upsert: true });
    }

    // 8c. Restore AI Strategic Reports
    let restoredAiReports = 0;
    for (const rep of Array.isArray(sections.aiReports) ? sections.aiReports : []) {
      if (!rep || !rep.reportType || !rep.period) continue;
      const copy = { ...rep };
      delete copy._id;
      delete copy.__v;
      try {
        await AiReport.findOneAndUpdate({ reportType: copy.reportType, period: copy.period }, { $set: copy }, { upsert: true });
        restoredAiReports += 1;
      } catch (e) {
        warnings.push(`Skipped AI report ${copy.reportType}/${copy.period}: ${e.message}`);
      }
    }

    // 8d. Merge WhatsApp Templates safely (never drops newer templates absent from old backups)
    let restoredWaTemplates = 0;
    if (sections.whatsappTemplates && typeof sections.whatsappTemplates === 'object') {
      const existingWa = await SystemSetting.findOne({ key: WHATSAPP_TEMPLATES_KEY }).lean();
      const mergedWa = { ...(existingWa?.value && typeof existingWa.value === 'object' ? existingWa.value : {}) };
      let changed = 0;
      for (const [k, v] of Object.entries(sections.whatsappTemplates)) {
        if (typeof v === 'string' && v.length <= 2500 && !k.startsWith('$') && !k.includes('.')) {
          mergedWa[k] = v;
          changed += 1;
        }
      }
      if (changed > 0) {
        await SystemSetting.updateOne({ key: WHATSAPP_TEMPLATES_KEY }, { $set: { value: mergedWa } }, { upsert: true });
        restoredWaTemplates = changed;
      }
    }

    // 8e. Restore non-secret AI settings only (never overwrites or imports API keys)
    if (sections.aiSettings && typeof sections.aiSettings === 'object') {
      for (const key of NON_SECRET_AI_KEYS) {
        if (typeof sections.aiSettings[key] === 'string' && sections.aiSettings[key].trim()) {
          await SystemSetting.updateOne({ key }, { $set: { value: sections.aiSettings[key].trim() } }, { upsert: true });
        }
      }
    }

    // 9. Recreate staff accounts that are missing. Backups hold no passwords, so they come back switched off with a
    //    random password: the owner sets a new one and activates them. Existing accounts are never changed, and a
    //    backup file can never create an owner.
    let restoredUsers = 0;
    for (const u of Array.isArray(sections.users) ? sections.users : []) {
      const email = String(u?.email || '').trim().toLowerCase();
      if (!email || !u.name || (await User.exists({ email }))) continue;
      await new User({
        name: String(u.name),
        email,
        password: crypto.randomBytes(24).toString('base64'),
        role: u.role === 'admin' ? 'admin' : 'employee',
        phone: u.phone || '',
        active: false,
        ...(Array.isArray(u.allowedMenus) ? { allowedMenus: u.allowedMenus } : {}),
      }).save();
      restoredUsers += 1;
    }

    res.json({
      success: true,
      formatDetected: format,
      checksumValid,
      warnings,
      message: `${restoredUsers > 0 ? `${restoredUsers} staff account(s) came back switched off: set a new password and activate them under Employees. ` : ''}` +
        `Database successfully restored from ${format === 'v2-full' ? 'full v2' : format} backup! Restored ${restoredCustomers} customer(s)` +
        `${generatedCustomerIds > 0 ? ` (${generatedCustomerIds} assigned new IDs)` : ''}` +
        `${safeMaxCustomerNum > 0 ? `, ID counter safely at ${safeMaxCustomerNum}` : ''}.`,
      counts: {
        customers: restoredCustomers,
        generatedCustomerIds,
        lostSales: restoredLostSales,
        dailyKpis: restoredKpis,
        users: restoredUsers,
        forms: restoredForms,
        salesTargets: restoredTargets,
        yearlyTargets: restoredYearlyTargets,
        branding: restoredBranding,
        aiReports: restoredAiReports,
        whatsappTemplates: restoredWaTemplates,
        ...restoredQuotes,
        ...restoredReferral,
      },
    });
  } catch (error) {
    console.error('Error restoring backup:', error);
    return sendServerError(res, error, 'backupController', 'Backup operation failed. Please check permissions and try again.');
  }
};
