const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const crypto = require('crypto');
const { toDateString } = require('../utils/date');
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
const Referrer = require('../models/Referrer');
const Commission = require('../models/Commission');
const Payout = require('../models/Payout');
const SystemSetting = require('../models/SystemSetting');
const CatalogCategory = require('../models/CatalogCategory');
const CatalogItem = require('../models/CatalogItem');
const Quotation = require('../models/Quotation');
const { SETTINGS_KEY: QUOTATION_SETTINGS_KEY } = require('../utils/quotation');
const { SETTINGS_KEY: COMMISSION_SETTINGS_KEY } = require('../utils/commission');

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
    fs.writeFileSync(CONFIG_FILE_PATH, JSON.stringify(config, null, 2), 'utf8');
  } catch (e) {
    console.error('Failed to save backup_config.json:', e);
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

/** Everything needed to rebuild the CRM. Passwords are deliberately left out of backup files. */
const buildBackupPayload = async (backupType, dateStr = toDateString(new Date())) => {
  const [rawCustomers, lostSales, dailyKpis, customerForms, sequenceConfigs, branding, users, salesTargets, referrers, commissions, payouts, commissionSetting, catalogCategories, catalogItems, quotations, quotationSetting] = await Promise.all([
    Customer.find({}).lean(),
    LostSale.find({}).lean(),
    DailyKPI.find({}).lean(),
    CustomerForm.find({}).lean(),
    Sequence.find({}).lean(),
    Branding.find({}).lean(),
    User.find({}, '-password -passwordVersion').lean(),
    SalesTarget.find({}).lean(),
    Referrer.find({}).lean(),
    Commission.find({}).lean(),
    Payout.find({}).lean(),
    SystemSetting.findOne({ key: COMMISSION_SETTINGS_KEY }).lean(),
    CatalogCategory.find({}).lean(),
    CatalogItem.find({}).lean(),
    Quotation.find({}).lean(),
    SystemSetting.findOne({ key: QUOTATION_SETTINGS_KEY }).lean(),
  ]);

  const customers = rawCustomers.map((c) => ({ ...c, data: c.data instanceof Map ? Object.fromEntries(c.data) : c.data || {} }));

  return {
    app: 'Vasantham Tiles & Sanitary Wares CRM',
    version: '1.0.0',
    backupType,
    createdAt: new Date().toISOString(),
    dateStr,
    counts: {
      customers: customers.length,
      lostSales: lostSales.length,
      dailyKpis: dailyKpis.length,
      customerForms: customerForms.length,
      salesTargets: salesTargets.length,
      users: users.length,
      referrers: referrers.length,
      commissions: commissions.length,
      payouts: payouts.length,
      catalogCategories: catalogCategories.length,
      catalogItems: catalogItems.length,
      quotations: quotations.length,
    },
    data: { customers, lostSales, dailyKpis, customerForms, sequenceConfigs, branding, salesTargets, users, referrers, commissions, payouts, commissionSettings: commissionSetting?.value || null, catalogCategories, catalogItems, quotations, quotationSettings: quotationSetting?.value || null },
  };
};

/**
 * GET /api/backup/export
 * The complete backup as a download (every record, however many there are).
 */
exports.exportBackup = async (req, res) => {
  try {
    res.json({ success: true, data: await buildBackupPayload('Manual Export') });
  } catch (error) {
    console.error('Error exporting backup:', error);
    res.status(500).json({ success: false, message: error.message });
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
    res.status(500).json({ success: false, message: error.message });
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
    res.status(500).json({ success: false, message: `Cannot access backup directory: ${error.message}` });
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
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * POST /api/backup/run
 * Performs full database backup (Customers, LostSales, KPIs, Forms, Sequence, Branding, Users, SalesTarget)
 * Only runs once per day unless force=true is passed.
 * Automatically enforces 30-backup retention policy.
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

    // Write file to disk
    fs.writeFileSync(fullPath, JSON.stringify(backupPayload, null, 2), 'utf8');

    // Optional off-PC secondary mirror copy (OneDrive, Google Drive, USB, LAN share)
    let mirroredTo = null;
    if (config.mirrorDir && typeof config.mirrorDir === 'string' && config.mirrorDir.trim()) {
      try {
        const mDir = path.resolve(config.mirrorDir.trim());
        if (!fs.existsSync(mDir)) fs.mkdirSync(mDir, { recursive: true });
        const mirrorPath = path.join(mDir, fileName);
        fs.copyFileSync(fullPath, mirrorPath);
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
      createdAt: now.toISOString(),
      counts: backupPayload.counts,
      totalBackupsRetained: remainingBackups.length,
    });
  } catch (error) {
    console.error('Error running auto backup:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * POST /api/backup/restore
 * Restores CRM database from uploaded/provided JSON backup
 * Supports both auto-backup ({ data: { customers, ... } }) and manual export ({ customers, ... })
 */
exports.restoreBackup = async (req, res) => {
  try {
    const payload = req.body?.backupData || req.body;
    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({ success: false, message: 'Invalid backup data provided.' });
    }

    // Support both data-wrapped and flat backup objects
    const sourceData = (payload.data && typeof payload.data === 'object') ? payload.data : payload;
    const rawCustomers = sourceData.customers || [];
    const branding = sourceData.branding || null;
    const sequenceConfigs = sourceData.sequenceConfigs || (sourceData.sequenceConfig ? [sourceData.sequenceConfig] : []);
    const customerForms = sourceData.customerForms || (sourceData.formSchema ? [sourceData.formSchema] : []);
    const lostSales = sourceData.lostSales || [];
    const dailyKpis = sourceData.dailyKpis || [];
    const salesTargets = sourceData.salesTargets || [];

    let restoredCustomers = 0;
    let maxIdVal = 0;

    // 1. Restore Customers via resilient bulkWrite upsert
    if (Array.isArray(rawCustomers) && rawCustomers.length > 0) {
      const ops = [];
      for (const item of rawCustomers) {
        const customerData = item.data ? (item.data instanceof Map ? Object.fromEntries(item.data) : item.data) : item;
        const customerId = item.customerId || customerData.customerId;
        if (!customerId) continue;

        const numMatch = String(customerId).match(/\d+/);
        if (numMatch) {
          const num = parseInt(numMatch[0], 10);
          if (num > maxIdVal) maxIdVal = num;
        }

        ops.push({
          updateOne: {
            filter: { customerId },
            update: {
              $set: {
                customerId,
                formVersion: item.formVersion || 1,
                data: customerData,
                status: item.status || customerData.status || 'Newly Contacted',
                notes: item.notes || customerData.notes || 'Restored from Backup',
                updatedBy: item.updatedBy || item.createdBy || { name: 'System Restore' },
                updatedAt: new Date(),
              },
              $setOnInsert: {
                createdAt: item.createdAt ? new Date(item.createdAt) : new Date(),
                createdBy: item.createdBy || { name: 'System Restore' },
              },
            },
            upsert: true,
          },
        });
      }

      if (ops.length > 0) {
        const result = await Customer.bulkWrite(ops, { ordered: false });
        restoredCustomers = (result.upsertedCount || 0) + (result.modifiedCount || 0) + (result.matchedCount || 0);
      }
    }

    // 2. Synchronize Sequence Counter to prevent subsequent ID collisions
    if (maxIdVal > 0) {
      await Sequence.findOneAndUpdate(
        { key: 'customer_id' },
        { $max: { currentValue: maxIdVal } },
        { upsert: true }
      );
    }

    // 3. Restore Branding if provided
    let restoredBranding = false;
    if (branding && typeof branding === 'object') {
      const bObj = Array.isArray(branding) ? branding[0] : branding;
      if (bObj) {
        delete bObj._id;
        delete bObj.__v;
        await Branding.findOneAndUpdate({}, { $set: bObj }, { upsert: true });
        restoredBranding = true;
      }
    }

    // 4. Restore Sequence configurations if provided
    if (Array.isArray(sequenceConfigs) && sequenceConfigs.length > 0) {
      for (const seq of sequenceConfigs) {
        if (!seq.key) continue;
        const seqData = { ...seq };
        delete seqData._id;
        delete seqData.__v;
        if (seq.key === 'customer_id' && maxIdVal > 0) {
          seqData.currentValue = Math.max(seqData.currentValue || 0, maxIdVal);
        }
        await Sequence.findOneAndUpdate({ key: seq.key }, { $set: seqData }, { upsert: true });
      }
    }

    // 5. Restore Lost Sales if provided
    let restoredLostSales = 0;
    if (Array.isArray(lostSales) && lostSales.length > 0) {
      const lsOps = lostSales.map((ls) => {
        const copy = { ...ls };
        const id = copy._id;
        delete copy._id;
        delete copy.__v;
        return {
          updateOne: {
            filter: id ? { _id: id } : { customerId: copy.customerId },
            update: { $set: copy },
            upsert: true,
          },
        };
      });
      if (lsOps.length > 0) {
        await LostSale.bulkWrite(lsOps, { ordered: false });
        restoredLostSales = lsOps.length;
      }
    }

    // 5b. Restore the product catalog, quotation settings and quotations
    const restoredQuotes = { categories: 0, items: 0, quotations: 0 };
    try {
      const idMap = new Map();
      for (const cat of Array.isArray(sourceData.catalogCategories) ? sourceData.catalogCategories : []) {
        const copy = { ...cat };
        const oldId = String(copy._id || '');
        delete copy._id;
        delete copy.__v;
        if (!copy.name) continue;
        copy.nameKey = String(copy.nameKey || copy.name).toLowerCase();
        const saved = await CatalogCategory.findOneAndUpdate({ nameKey: copy.nameKey }, { $set: copy }, { upsert: true, new: true });
        if (oldId) idMap.set(oldId, saved._id);
        restoredQuotes.categories += 1;
      }
      for (const it of Array.isArray(sourceData.catalogItems) ? sourceData.catalogItems : []) {
        const copy = { ...it };
        delete copy._id;
        delete copy.__v;
        const catId = idMap.get(String(copy.category));
        if (!catId || !copy.name) continue;
        copy.category = catId;
        await CatalogItem.findOneAndUpdate({ category: catId, name: copy.name, size: copy.size || '' }, { $set: copy }, { upsert: true });
        restoredQuotes.items += 1;
      }
      if (sourceData.quotationSettings && typeof sourceData.quotationSettings === 'object') {
        await SystemSetting.updateOne({ key: QUOTATION_SETTINGS_KEY }, { $set: { value: sourceData.quotationSettings } }, { upsert: true });
      }
      if (restoredQuotes.categories > 0) await SystemSetting.updateOne({ key: 'catalog_seeded' }, { $set: { value: true } }, { upsert: true });
      for (const q of Array.isArray(sourceData.quotations) ? sourceData.quotations : []) {
        const copy = { ...q };
        delete copy._id;
        delete copy.__v;
        if (!copy.number) continue;
        await Quotation.findOneAndUpdate({ number: copy.number }, { $set: copy }, { upsert: true });
        restoredQuotes.quotations += 1;
      }
    } catch (quoteErr) {
      console.warn('[Restore] Catalog / quotation restore notice:', quoteErr.message);
    }

    // 6. Restore Customer Forms if provided
    let restoredForms = 0;
    if (Array.isArray(customerForms) && customerForms.length > 0) {
      for (const form of customerForms) {
        const fCopy = { ...form };
        delete fCopy._id;
        delete fCopy.__v;
        if (fCopy.version) {
          await CustomerForm.findOneAndUpdate({ version: fCopy.version }, { $set: fCopy }, { upsert: true });
          restoredForms++;
        }
      }
    }

    // 7. Restore Sales Targets if provided
    let restoredTargets = 0;
    if (Array.isArray(salesTargets) && salesTargets.length > 0) {
      for (const target of salesTargets) {
        const tCopy = { ...target };
        delete tCopy._id;
        delete tCopy.__v;
        if (tCopy.month) {
          await SalesTarget.findOneAndUpdate({ month: tCopy.month }, { $set: tCopy }, { upsert: true });
          restoredTargets++;
        }
      }
    }

    // 8. Restore daily KPI history (one entry per person per day)
    let restoredKpis = 0;
    const kpiOps = (Array.isArray(dailyKpis) ? dailyKpis : [])
      .filter((k) => k && k.dateString && k.staffName)
      .map((k) => {
        const copy = { ...k };
        delete copy._id;
        delete copy.__v;
        return { updateOne: { filter: { dateString: copy.dateString, staffName: copy.staffName }, update: { $set: copy }, upsert: true } };
      });
    if (kpiOps.length > 0) {
      await DailyKPI.bulkWrite(kpiOps, { ordered: false });
      restoredKpis = kpiOps.length;
    }

    // 8b. Referrers, their commission and payments (commission is matched to customers by customer ID,
    //     because customer records get new internal ids when restored into an empty database)
    const restoredReferral = { referrers: 0, commissions: 0, payouts: 0 };
    for (const r of Array.isArray(sourceData.referrers) ? sourceData.referrers : []) {
      if (!r || !r.code || !r.phoneKey) continue;
      const copy = { ...r };
      delete copy._id;
      delete copy.__v;
      try {
        await Referrer.findOneAndUpdate({ code: copy.code }, { $set: copy }, { upsert: true });
        restoredReferral.referrers += 1;
      } catch (e) {
        console.warn('[Restore] Skipped referrer', copy.code, e.message);
      }
    }
    if (restoredReferral.referrers > 0) {
      const max = (await Referrer.find({}, 'code').lean()).reduce((m, r) => Math.max(m, parseInt((String(r.code).match(/\d+/) || ['0'])[0], 10)), 0);
      await Sequence.updateOne({ key: 'referrer_id' }, { $max: { currentValue: max }, $setOnInsert: { prefix: 'REF-', padding: 4, startValue: 1, step: 1, description: 'Referrer code counter' } }, { upsert: true });
    }
    for (const c of Array.isArray(sourceData.commissions) ? sourceData.commissions : []) {
      if (!c || !c.customerId || !c.referrerCode) continue;
      // a deleted customer's cancelled commission keeps its original link, so its history is not lost
      const customer = await Customer.findOne({ customerId: c.customerId }).select('_id').lean();
      const ref = customer ? customer._id : c.customerRef;
      if (!ref) continue;
      const copy = { ...c, customerRef: ref };
      delete copy._id;
      delete copy.__v;
      try {
        await Commission.findOneAndUpdate({ customerRef: ref }, { $set: copy }, { upsert: true });
        restoredReferral.commissions += 1;
      } catch (e) {
        console.warn('[Restore] Skipped commission', c.customerId, e.message);
      }
    }
    for (const p of Array.isArray(sourceData.payouts) ? sourceData.payouts : []) {
      if (!p || !p._id || !p.referrerCode) continue;
      const copy = { ...p };
      const id = copy._id;
      delete copy._id;
      delete copy.__v;
      try {
        await Payout.findOneAndUpdate({ _id: id }, { $set: copy }, { upsert: true });
        restoredReferral.payouts += 1;
      } catch (e) {
        console.warn('[Restore] Skipped payout', id, e.message);
      }
    }
    if (sourceData.commissionSettings && typeof sourceData.commissionSettings === 'object') {
      await SystemSetting.findOneAndUpdate({ key: COMMISSION_SETTINGS_KEY }, { $set: { value: sourceData.commissionSettings } }, { upsert: true });
    }

    // 9. Recreate staff accounts that are missing. Backups hold no passwords, so they come back switched off with a
    //    random password: the owner sets a new one and activates them. Existing accounts are never changed, and a
    //    backup file can never create an owner.
    let restoredUsers = 0;
    for (const u of Array.isArray(sourceData.users) ? sourceData.users : []) {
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
      message: `${restoredUsers > 0 ? `${restoredUsers} staff account(s) came back switched off: set a new password and activate them under Employees. ` : ''}` +
        `Database successfully restored! Restored ${restoredCustomers} customers, updated ID counter to ${maxIdVal}, and restored system configurations.`,
      counts: {
        customers: restoredCustomers,
        lostSales: restoredLostSales,
        dailyKpis: restoredKpis,
        users: restoredUsers,
        forms: restoredForms,
        salesTargets: restoredTargets,
        branding: restoredBranding,
        ...restoredReferral,
      },
    });
  } catch (error) {
    console.error('Error restoring backup:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};
