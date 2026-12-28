// Checks for bulk-update, duplicate merge, auditLog, staff stats/reset-password, SSE /api/events,
// and secondary backup mirror path. Called by api.test.js against the isolated "_test" database.
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

module.exports = async ({ makeRequest, baseUrl, ownerToken }) => {
  const Customer = require('../models/Customer');
  const Quotation = require('../models/Quotation');
  const LostSale = require('../models/LostSale');

  let passed = 0;
  const check = (condition, label, detail = '') => {
    if (!condition) {
      throw new Error(`${label}${detail ? ` -> ${typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 400)}` : ''}`);
    }
    passed += 1;
    console.log(`  ✅ ${label}`);
  };
  const as = (token) => ({ Authorization: `Bearer ${token}` });
  const call = (token, url, method = 'GET', body) => makeRequest(url, { method, headers: as(token), body });

  console.log('\n[New Features] Customer audit trail, bulk-update & duplicate merge...');
  const leadA = await call(ownerToken, '/api/customers', 'POST', {
    data: {
      entryDate: '2026-09-01',
      customerName: 'Merge Primary',
      phone: '9876500111',
      location: 'Madurai',
      salesperson: 'Staff Alpha',
      customerType: 'Building Owner',
      quotationValue: 50000,
      status: 'Quotation',
      nextFollowUp: '2026-09-10',
    },
    notes: 'First visit note',
  });
  check(leadA.status === 201, 'created primary customer A');
  const idA = leadA.data.data._id;
  const cidA = leadA.data.data.customerId;

  const leadB = await call(ownerToken, '/api/customers', 'POST', {
    data: {
      entryDate: '2026-09-02',
      customerName: 'Merge Duplicate',
      phone: '+91 98765 00111',
      location: '',
      salesperson: 'Staff Beta',
      customerType: 'Building Owner',
      quotationValue: 120000,
      status: 'Negotiation',
      nextFollowUp: '2026-09-20',
    },
    notes: 'Second visit note',
  });
  check(leadB.status === 201, 'created duplicate customer B with same 10-digit phone');
  const idB = leadB.data.data._id;
  const cidB = leadB.data.data.customerId;

  // Bulk update
  const bulkRes = await call(ownerToken, '/api/customers/bulk-update', 'POST', {
    ids: [idA, idB],
    salesperson: 'Bulk Assignee',
    nextFollowUp: '2026-09-25',
  });
  check(bulkRes.status === 200 && bulkRes.data.updatedCount === 2, 'bulk-update reassigns and reschedules both customers', bulkRes.data);

  const updatedA = await Customer.findById(idA).lean();
  check(
    Array.isArray(updatedA.auditLog) && updatedA.auditLog.some((e) => e.field === 'salesperson' && e.to === 'Bulk Assignee'),
    'auditLog records salesperson change from bulk-update',
    updatedA.auditLog
  );

  // Duplicates detection
  const dupRes = await call(ownerToken, '/api/customers/duplicates');
  check(
    dupRes.status === 200 && dupRes.data.data.some((g) => g.phoneKey === '9876500111' && g.records.length === 2),
    'duplicates endpoint groups matching 10-digit phones',
    dupRes.data
  );

  // Link a quotation & lost sale to duplicate B before merging
  const quoteOnB = await Quotation.create({
    number: `QT-MERGE-${Date.now()}`,
    customerRef: idB,
    customerId: cidB,
    customerName: 'Merge Duplicate',
    lines: [{ name: 'Tile', qty: 2, rate: 500, amount: 1000 }],
    subtotal: 1000,
    total: 1000,
    status: 'draft',
  });
  const lostOnB = await LostSale.create({
    customerRef: idB,
    customerId: cidB,
    customerName: 'Merge Duplicate',
    phone: '9876500111',
    salesperson: 'Bulk Assignee',
    quoteValue: 120000,
    lostReason: 'Price',
    competitor: 'Rival',
    dateString: '2026-09-02',
  });

  // Merge B into A
  const mergeRes = await call(ownerToken, '/api/customers/merge', 'POST', { primaryId: idA, duplicateId: idB });
  check(mergeRes.status === 200 && mergeRes.data.success, 'merge endpoint succeeds', mergeRes.data);

  const mergedA = await Customer.findById(idA).lean();
  const deletedB = await Customer.findById(idB).lean();
  const relinkedQ = await Quotation.findById(quoteOnB._id).lean();
  const relinkedL = await LostSale.findById(lostOnB._id).lean();
  check(!deletedB, 'duplicate customer B is deleted after merge');
  check(Number(mergedA.data.quotationValue) === 120000, 'merge retains higher quotationValue', mergedA.data);
  check(mergedA.notes.includes(cidB) && mergedA.notes.includes('Second visit note'), 'merge appends duplicate notes', mergedA.notes);
  check(String(relinkedQ.customerRef) === String(idA) && relinkedQ.customerId === cidA, 'quotation re-links to primary customer');
  check(String(relinkedL.customerRef) === String(idA) && relinkedL.customerId === cidA, 'lost sale re-links to primary customer');

  console.log('\n[New Features] Staff stats & quick password reset...');
  const staffCreate = await call(ownerToken, '/api/users', 'POST', {
    name: 'Reset Tester',
    email: 'reset.tester@example.test',
    password: 'Initial-Password-1',
    role: 'employee',
  });
  check(staffCreate.status === 201, 'created staff user for reset-password test');
  const staffId = staffCreate.data.data._id;

  const firstLogin = await makeRequest('/api/auth/login', {
    method: 'POST',
    body: { email: 'reset.tester@example.test', password: 'Initial-Password-1' },
  });
  check(firstLogin.status === 200, 'staff logs in with initial password');
  const oldToken = firstLogin.data.data.token;

  const withStats = await call(ownerToken, '/api/users?withStats=1');
  const testedUser = (withStats.data.data || []).find((u) => String(u._id) === String(staffId));
  check(
    withStats.status === 200 && testedUser && testedUser.stats && testedUser.lastLoginAt,
    'users?withStats=1 returns activity stats and lastLoginAt',
    testedUser
  );

  const resetRes = await call(ownerToken, `/api/users/${staffId}/reset-password`, 'POST', { password: 'New-Password-99' });
  check(resetRes.status === 200, 'reset-password succeeds', resetRes.data);

  const staleCheck = await call(oldToken, '/api/customers');
  check(staleCheck.status === 401, 'old token is rejected after password reset');

  const newLogin = await makeRequest('/api/auth/login', {
    method: 'POST',
    body: { email: 'reset.tester@example.test', password: 'New-Password-99' },
  });
  check(newLogin.status === 200, 'staff logs in with new password');

  console.log('\n[New Features] Live SSE /api/events...');
  const unauthSse = await makeRequest('/api/events');
  check(unauthSse.status === 401, 'unauthenticated /api/events is rejected');

  check((await makeRequest('/api/events/ticket', { method: 'POST' })).status === 401, 'ticket issuance requires authentication');
  check((await makeRequest('/api/events?token=' + ownerToken)).status === 401, 'session URLs are rejected');
  const issued = await call(ownerToken, '/api/events/ticket', 'POST');
  const reqUrl = new URL(`${baseUrl}/api/events?ticket=${issued.data.ticket}`);
  const sseReceived = await new Promise((resolve, reject) => {
    let settled = false;
    let buf = '';
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        req.destroy();
        reject(new Error(`SSE timed out waiting for change event. Buffer: ${buf}`));
      }
    }, 5000);

    const req = http.get(reqUrl, (res) => {
      if (res.statusCode !== 200) {
        clearTimeout(timer);
        settled = true;
        reject(new Error(`SSE returned HTTP ${res.statusCode}`));
        return;
      }
      res.setEncoding('utf8');
      res.on('data', async (chunk) => {
        buf += chunk;
        if (buf.includes('event: connected') && !buf.includes('__triggered__')) {
          buf += '__triggered__';
          call(ownerToken, '/api/customers/bulk-update', 'POST', { ids: [idA], nextFollowUp: '2026-09-28' }).catch(() => {});
        }
        if (buf.includes('event: change') && buf.includes('"topic":"customers"')) {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            req.destroy();
            resolve(true);
          }
        }
      });
    });
    req.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    });
  });
  check((await makeRequest(reqUrl.pathname + reqUrl.search)).status === 401, 'stream credentials cannot be replayed');
  check(sseReceived, 'SSE /api/events connects and broadcasts customer change event');

  console.log('\n[New Features] Backup secondary mirror...');
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vcrm-bak-test-'));
  const primaryDir = path.join(tmpRoot, 'primary');
  const mirrorDir = path.join(tmpRoot, 'mirror');
  try {
    const cfgRes = await call(ownerToken, '/api/backup/config', 'POST', { backupDir: primaryDir, mirrorDir });
    check(cfgRes.status === 200, 'backup config accepts primaryDir and mirrorDir', cfgRes.data);

    const sameDirRes = await call(ownerToken, '/api/backup/config', 'POST', { backupDir: primaryDir, mirrorDir: primaryDir });
    check(sameDirRes.status === 400, 'backup config rejects identical primary and mirror folders');

    const runRes = await call(ownerToken, '/api/backup/run', 'POST', { force: true });
    check(runRes.status === 200 && Boolean(runRes.data.mirroredTo), 'backup run copies archive to mirrorDir', runRes.data);
    check(fs.existsSync(runRes.data.filePath) && fs.existsSync(runRes.data.mirroredTo), 'both primary and mirror backup files exist on disk');

    const infoRes = await call(ownerToken, '/api/backup/config');
    check(infoRes.status === 200 && infoRes.data.data.mirrorActive === true, 'backup config reports mirrorActive=true', infoRes.data.data);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }

  console.log('\n[New Features] Custom B&W quotation schema, import & e-sign removal...');
  const schemaRes = await call(ownerToken, '/api/quotations/template-schema');
  check(
    schemaRes.status === 200 &&
      schemaRes.data?.data?.endpoints?.importQuotation === 'POST /api/quotations/import' &&
      Boolean(schemaRes.data?.data?.sampleImportPayload?.lines?.length),
    'template-schema returns endpoints, branding, settings & sampleImportPayload',
    schemaRes.data
  );

  const badImport = await call(ownerToken, '/api/quotations/import', 'POST', { customerName: 'Missing Lines' });
  check(badImport.status === 400, 'import rejects quotation without lines with 400', badImport.data);

  const goodImport = await call(ownerToken, '/api/quotations/import', 'POST', {
    customerName: 'Imported B&W Client',
    phone: '9876543210',
    lines: [
      {
        room: 'Living Floor',
        category: 'Tiles',
        name: 'Vitrified Tile 600x1200mm',
        unit: 'box',
        qty: 10,
        rate: 800,
        taxPct: 18,
      },
    ],
  });
  check(goodImport.status === 201 && Boolean(goodImport.data?.data?._id), 'import creates valid draft quotation', goodImport.data);
  const importedId = goodImport.data.data._id;

  const removedSign = await call(ownerToken, `/api/quotations/${importedId}/sign`, 'POST', { signerName: 'Test' });
  check(removedSign.status === 404, 'removed e-sign route returns 404', removedSign.data);

  const printLinkRes = await call(ownerToken, `/api/quotations/${importedId}/print-link`);
  check(printLinkRes.status === 200 && Boolean(printLinkRes.data?.data?.path), 'print-link returns signed print URL');
  const htmlFetch = await fetch(`${baseUrl}${printLinkRes.data.data.path}`);
  const htmlText = await htmlFetch.text();
  check(
    htmlFetch.status === 200 &&
      htmlText.includes('Grand Total') &&
      (htmlText.includes('#111111') || htmlText.includes('#111')) &&
      !htmlText.includes('#2563EB') &&
      !htmlText.includes('openSignModal'),
    'public print HTML renders monochrome B&W quotation without e-sign widgets'
  );

  console.log(`  ✅ All ${passed} new-feature checks passed`);
};
