// Comprehensive checks for full v2 backup export/restore, secret exclusion, compact atomic writes,
// checksum verification, reference re-linking, sequence $max safety, and legacy/old basic backup imports.
const fs = require('fs');
const os = require('os');
const path = require('path');

module.exports = async ({ makeRequest, ownerToken }) => {
  const Customer = require('../models/Customer');
  const LostSale = require('../models/LostSale');
  const Quotation = require('../models/Quotation');
  const YearlyTarget = require('../models/YearlyTarget');
  const AiReport = require('../models/AiReport');
  const Sequence = require('../models/Sequence');
  const SystemSetting = require('../models/SystemSetting');
  const DailyKPI = require('../models/DailyKPI');
  const SalesTarget = require('../models/SalesTarget');

  let passed = 0;
  const check = (condition, label, detail = '') => {
    if (!condition) {
      throw new Error(`${label}${detail ? ` -> ${typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 400)}` : ''}`);
    }
    passed += 1;
    console.log(`  ✅ ${label}`);
  };
  const as = (token) => ({ Authorization: `Bearer ${token}` });
  const call = (url, method = 'GET', body) => makeRequest(url, { method, headers: as(ownerToken), body });

  console.log('\n[Backup v2] Full export, secret exclusion & checksum...');
  // Seed yearly target, AI report, WhatsApp template, AI provider + secret keys, customer w/ auditLog, quote, lost sale
  await YearlyTarget.findOneAndUpdate({ year: '2026' }, { $set: { year: '2026', target: 50000000 } }, { upsert: true });
  await AiReport.findOneAndUpdate(
    { reportType: 'monthly', period: '2026-11' },
    { $set: { reportType: 'monthly', period: '2026-11', title: 'November Backup Test Report', summary: 'Solid growth.' } },
    { upsert: true }
  );
  await SystemSetting.updateOne(
    { key: 'whatsapp_status_templates' },
    { $set: { value: { new_lead: 'Custom New Lead Msg', order_confirmed: 'Confirmed!' } } },
    { upsert: true }
  );
  await SystemSetting.updateOne({ key: 'aiProvider' }, { $set: { value: 'gemini' } }, { upsert: true });
  await SystemSetting.updateOne({ key: 'geminiApiKey' }, { $set: { value: 'TOP_SECRET_GEMINI_KEY_12345' } }, { upsert: true });
  await SystemSetting.updateOne({ key: 'openaiApiKey' }, { $set: { value: 'TOP_SECRET_OPENAI_KEY_67890' } }, { upsert: true });

  const custRes = await call('/api/customers', 'POST', {
    data: {
      entryDate: '2026-11-10',
      customerName: 'Backup Full Client',
      phone: '9888877777',
      location: 'Madurai South',
      salesperson: 'Backup Tester',
      customerType: 'Building Owner',
      quotationValue: 95000,
      status: 'Quotation',
      customExtraField: 'KEEP_ME_ON_LEGACY_RESTORE',
    },
    notes: 'Original full note',
  });
  check(custRes.status === 201, 'created customer for backup v2 test');
  const custId = custRes.data.data.customerId;
  const oldCustOid = custRes.data.data._id;

  // Stamp auditLog entry directly so we verify restore preserves it
  await Customer.updateOne(
    { _id: oldCustOid },
    { $set: { auditLog: [{ at: new Date('2026-11-11T10:00:00Z'), by: 'Owner', field: 'status', from: 'New Lead', to: 'Quotation' }] } }
  );

  const quoteDoc = await Quotation.create({
    number: 'QT-00999',
    baseNumber: 'QT-00999',
    revision: 0,
    customerRef: oldCustOid,
    customerId: custId,
    customerName: 'Backup Full Client',
    lines: [{ name: 'Porcelain Tile', qty: 10, rate: 950, amount: 9500 }],
    subtotal: 9500,
    total: 9500,
    status: 'draft',
  });
  await Sequence.findOneAndUpdate({ key: 'quotation_no' }, { $max: { currentValue: 999 } }, { upsert: true });

  await LostSale.create({
    customerRef: oldCustOid,
    customerId: custId,
    customerName: 'Backup Full Client',
    phone: '9888877777',
    salesperson: 'Backup Tester',
    quoteValue: 95000,
    lostReason: 'Timing',
    competitor: 'Other',
    dateString: '2026-11-12',
  });

  const exp = await call('/api/backup/export');
  check(exp.status === 200 && exp.data?.data?.schemaVersion === 2, 'export returns schemaVersion 2');
  const payload = exp.data.data;
  const payloadText = JSON.stringify(payload);
  check(typeof payload.checksum === 'string' && payload.checksum.length === 64, 'export includes SHA-256 checksum');
  check(payload.data.yearlyTargets.length >= 1 && payload.data.aiReports.length >= 1, 'export includes yearlyTargets and aiReports', payload.counts);
  check(payload.data.whatsappTemplates?.new_lead === 'Custom New Lead Msg', 'export includes server-side whatsappTemplates');
  check(payload.data.aiSettings?.aiProvider === 'gemini', 'export includes non-secret aiSettings');
  check(
    !payloadText.includes('TOP_SECRET_GEMINI_KEY_12345') &&
      !payloadText.includes('TOP_SECRET_OPENAI_KEY_67890') &&
      !/"password"/.test(payloadText),
    'export excludes passwords and AI API keys'
  );

  console.log('\n[Backup v2] Full round-trip restore into wiped collections & ref re-linking...');
  await Promise.all([
    Customer.deleteOne({ customerId: custId }),
    Quotation.deleteOne({ _id: quoteDoc._id }),
    LostSale.deleteMany({ customerId: custId }),
    YearlyTarget.deleteOne({ year: '2026' }),
    AiReport.deleteOne({ reportType: 'monthly', period: '2026-11' }),
    SystemSetting.deleteOne({ key: 'whatsapp_status_templates' }),
    SystemSetting.deleteOne({ key: 'aiProvider' }),
    Sequence.updateOne({ key: 'quotation_no' }, { $set: { currentValue: 1 } }),
  ]);

  const resFull = await call('/api/backup/restore', 'POST', { backupData: payload });
  check(resFull.status === 200 && resFull.data.checksumValid === true, 'v2 restore succeeds with valid checksum', resFull.data);
  check(
    resFull.data.counts.yearlyTargets >= 1 &&
      resFull.data.counts.aiReports >= 1 &&
      resFull.data.counts.whatsappTemplates >= 2 &&
      resFull.data.counts.quotations >= 1,
    'v2 restore counts include all new collections',
    resFull.data.counts
  );

  const restoredCust = await Customer.findOne({ customerId: custId }).lean();
  const restoredQuote = await Quotation.findOne({ number: 'QT-00999' }).lean();
  const restoredLost = await LostSale.findOne({ customerId: custId }).lean();
  const quoteSeq = await Sequence.findOne({ key: 'quotation_no' }).lean();
  const restoredAiKey = await SystemSetting.findOne({ key: 'geminiApiKey' }).lean();
  check(
    restoredCust && restoredCust.auditLog?.length === 1 && restoredCust.auditLog[0].field === 'status',
    'restore preserves customer auditLog'
  );
  check(
    restoredQuote && String(restoredQuote.customerRef) === String(restoredCust._id),
    'restore re-links quotation.customerRef to restored customer'
  );
  check(
    restoredLost && String(restoredLost.customerRef) === String(restoredCust._id),
    'restore re-links lostSale.customerRef to restored customer'
  );
  check(quoteSeq && quoteSeq.currentValue >= 999, 'restore syncs quotation_no sequence upward to >= 999', quoteSeq);
  check(restoredAiKey?.value === 'TOP_SECRET_GEMINI_KEY_12345', 'restore never wipes existing AI API keys');

  console.log('\n[Backup Legacy] Old basic backup import (non-destructive)...');
  // 1. Bare JSON array with flat fields, legacy aliases (name/mobile), AND one row with no customerId
  const legacyArrayBackup = [
    {
      customerId: custId,
      name: 'Backup Full Client (Legacy Update)',
      mobile: '9888877777',
      location: 'Updated From Basic Backup',
    },
    {
      name: 'No-ID Legacy Walk-in',
      mobile: '9777766666',
      location: 'Old Sheet',
    },
  ];
  const resLegacyArr = await call('/api/backup/restore', 'POST', { backupData: legacyArrayBackup });
  check(
    resLegacyArr.status === 200 &&
      resLegacyArr.data.formatDetected === 'legacy-customers-array' &&
      resLegacyArr.data.counts.generatedCustomerIds === 1,
    'old basic array backup imports and generates ID for row missing customerId',
    resLegacyArr.data
  );

  const afterLegacyCust = await Customer.findOne({ customerId: custId }).lean();
  const afterLegacyData = afterLegacyCust.data instanceof Map ? Object.fromEntries(afterLegacyCust.data) : afterLegacyCust.data;
  check(
    afterLegacyData.location === 'Updated From Basic Backup' &&
      afterLegacyData.customExtraField === 'KEEP_ME_ON_LEGACY_RESTORE' &&
      afterLegacyCust.auditLog?.length === 1,
    'old basic restore updates matching fields WITHOUT wiping newer fields or auditLog',
    afterLegacyData
  );
  check((await Quotation.countDocuments({ number: 'QT-00999' })) === 1, 'old basic restore leaves quotations untouched');
  check((await YearlyTarget.countDocuments({ year: '2026' })) === 1, 'old basic restore leaves yearlyTargets untouched');

  // 2. Old flat v0 backup with LOWER sequence counter + legacy key aliases
  const beforeSeq = (await Sequence.findOne({ key: 'customer_id' }).lean())?.currentValue || 0;
  const legacyFlatBackup = {
    sequenceConfig: { key: 'customer_id', prefix: 'CUS-', currentValue: 1, padding: 6 },
    dailyKPIs: [{ dateString: '2026-07-01', staffName: 'Old Staff', ordersCount: 1, salesValue: 12000 }],
    targets: [{ month: '2026-07', target: 400000 }],
    lost_sales: [{ customerName: 'Legacy Lost Deal', salesperson: 'Old Staff', quoteValue: 25000, lostReason: 'Price', dateString: '2026-07-02' }],
  };
  const resFlat = await call('/api/backup/restore', 'POST', { backupData: legacyFlatBackup });
  const afterSeq = (await Sequence.findOne({ key: 'customer_id' }).lean())?.currentValue || 0;
  check(resFlat.status === 200 && resFlat.data.formatDetected === 'legacy-flat', 'old flat backup restores cleanly', resFlat.data);
  check(afterSeq >= beforeSeq && afterSeq > 1, 'old backup with lower sequence counter NEVER lowers DB counter', { beforeSeq, afterSeq });
  check((await DailyKPI.countDocuments({ dateString: '2026-07-01', staffName: 'Old Staff' })) === 1, 'legacy dailyKPIs alias restored');
  check((await SalesTarget.countDocuments({ month: '2026-07' })) === 1, 'legacy targets alias restored');
  check((await LostSale.countDocuments({ customerName: 'Legacy Lost Deal' })) === 1, 'legacy lost_sales alias restored');

  console.log('\n[Backup v2] Tampered checksum warning...');
  const tampered = JSON.parse(JSON.stringify(payload));
  tampered.data.customers[0].notes = 'tampered note';
  const resTamper = await call('/api/backup/restore', 'POST', { backupData: tampered });
  check(
    resTamper.status === 200 && resTamper.data.checksumValid === false && resTamper.data.warnings.length > 0,
    'tampered checksum reports checksumValid=false warning without crashing',
    resTamper.data
  );

  console.log('\n[Backup v2] Compact atomic file write to primary & mirror...');
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vcrm-bak-v2-'));
  const primaryDir = path.join(tmpRoot, 'primary');
  const mirrorDir = path.join(tmpRoot, 'mirror');
  try {
    await call('/api/backup/config', 'POST', { backupDir: primaryDir, mirrorDir });
    const runRes = await call('/api/backup/run', 'POST', { force: true });
    check(runRes.status === 200 && runRes.data.schemaVersion === 2 && runRes.data.sizeBytes > 0, 'run writes v2 compact backup');
    const rawFile = fs.readFileSync(runRes.data.filePath, 'utf8');
    check(!rawFile.includes('\n  "app"'), 'auto-backup file uses compact JSON (no pretty-print bloat)');
    const leftovers = [
      ...fs.readdirSync(primaryDir).filter((f) => f.includes('.tmp-')),
      ...fs.readdirSync(mirrorDir).filter((f) => f.includes('.tmp-')),
    ];
    check(leftovers.length === 0, 'atomic rename leaves no stray .tmp files in primary or mirror');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }

  console.log(`  ✅ All ${passed} backup v2 & legacy restore checks passed`);
};
