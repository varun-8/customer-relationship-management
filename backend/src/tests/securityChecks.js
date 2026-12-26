// Regression checks for the security and data fixes. Called by api.test.js, against the throwaway "_test" database.
const fs = require('fs');
const http = require('http');
const path = require('path');
const jwt = require('jsonwebtoken');

module.exports = async ({ makeRequest, baseUrl, ownerToken, ownerPassword, ownerEmail }) => {
  const Customer = require('../models/Customer');
  const LostSale = require('../models/LostSale');
  const DailyKPI = require('../models/DailyKPI');
  const Sequence = require('../models/Sequence');
  const User = require('../models/User');

  let passed = 0;
  const check = (condition, label, detail = '') => {
    if (!condition) throw new Error(`${label}${detail ? ` -> ${typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 300)}` : ''}`);
    passed += 1;
    console.log(`  ✅ ${label}`);
  };
  const as = (token) => ({ Authorization: `Bearer ${token}` });
  const login = (email, password) => makeRequest('/api/auth/login', { method: 'POST', body: { email, password } });
  const addStaff = async (token, name, email, password, extra = {}) => {
    const res = await makeRequest('/api/users', { method: 'POST', headers: as(token), body: { name, email, password, ...extra } });
    if (res.status !== 201) throw new Error(`could not create ${name}: ${JSON.stringify(res.data)}`);
    const session = await login(email, password);
    return { id: res.data.data._id || res.data.data.id, token: session.data.data.token };
  };
  const customer = (name, phone, salesperson, extra = {}) => ({
    data: {
      entryDate: '2026-08-17', customerName: name, phone, location: 'Madurai', leadSource: 'Walk-in', salesperson,
      customerType: 'Building Owner', houseStage: 'Plastering', requirement: ['Tiles'], quotationValue: 150000,
      status: 'Quotation', nextFollowUp: '2026-08-25', ...extra,
    },
  });
  const createCustomer = (token, body) => makeRequest('/api/customers', { method: 'POST', headers: as(token), body });

  console.log('\n[Security] Nothing works without a sign-in...');
  const open = [
    ['GET', '/api/users'], ['GET', '/api/customers'], ['GET', '/api/customer-form'], ['GET', '/api/dashboard/metrics'],
    ['GET', '/api/followups'], ['GET', '/api/backup/export'], ['POST', '/api/backup/restore'],
    ['PUT', '/api/users/000000000000000000000001'], ['DELETE', '/api/customers/CUS-000001'], ['POST', '/api/auth/register'],
  ];
  const statuses = [];
  for (const [method, url] of open) statuses.push((await makeRequest(url, { method, body: method === 'GET' ? undefined : {} })).status);
  check(statuses.every((s) => s === 401), `${open.length} routes refuse a request with no sign-in`, statuses.join(','));

  const forged = jwt.sign({ id: '000000000000000000000001' }, 'fallback_secret');
  const owner = await User.findOne({ role: 'owner' }).lean();
  const forged2 = jwt.sign({ id: String(owner._id), pv: 0 }, 'vasantham_jwt_secret_key_2026');
  const f1 = await makeRequest('/api/customers', { headers: as(forged) });
  const f2 = await makeRequest('/api/customers', { headers: as(forged2) });
  check(f1.status === 401 && f2.status === 401, 'tokens signed with the old built-in keys are refused', `${f1.status},${f2.status}`);

  const publicLogin = await makeRequest('/api/branding');
  check(publicLogin.status === 200, 'sign-in screen branding is still public');

  console.log('\n[Security] Accounts and passwords...');
  const staff = await addStaff(ownerToken, 'Password Tester', 'pw.tester@example.test', 'First-Pass-11');
  const reg = await makeRequest('/api/auth/register', { method: 'POST', headers: as(staff.token), body: { name: 'X', email: 'x@example.test', password: 'Private-Pass-1', role: 'owner' } });
  check(reg.status === 403, 'staff cannot register accounts (let alone an owner)', reg.data);

  const builtIn = await makeRequest(`/api/users/${staff.id}`, { method: 'PUT', headers: as(ownerToken), body: { password: 'vasantham@2026' } });
  const tooShort = await makeRequest(`/api/users/${staff.id}`, { method: 'PUT', headers: as(ownerToken), body: { password: '123' } });
  check(builtIn.status === 400 && tooShort.status === 400, 'built-in and too-short passwords are refused, not silently ignored');

  const changed = await makeRequest(`/api/users/${staff.id}`, { method: 'PUT', headers: as(ownerToken), body: { password: 'Second-Pass-22' } });
  const oldSession = await makeRequest('/api/customers', { headers: as(staff.token) });
  const oldPass = await login('pw.tester@example.test', 'First-Pass-11');
  const newPass = await login('pw.tester@example.test', 'Second-Pass-22');
  check(changed.status === 200 && oldSession.status === 401, 'after a password change, a device signed in with the old one is signed out');
  check(oldPass.status === 401 && newPass.status === 200, 'only the new password works');

  const ownerStrong = 'Owner-Private-33';
  const selfChange = await makeRequest(`/api/users/${owner._id}`, { method: 'PUT', headers: as(ownerToken), body: { password: ownerStrong } });
  const keepsWorking = await makeRequest('/api/customers', { headers: as(selfChange.data.token) });
  check(selfChange.status === 200 && Boolean(selfChange.data.token) && keepsWorking.status === 200, 'changing your own password keeps the current device signed in');
  const overrideTry = await login(ownerEmail, ownerPassword);
  const stillNew = await login(ownerEmail, ownerStrong);
  check(overrideTry.status === 401 && stillNew.status === 200 && stillNew.data.data.usesDefaultPassword === false, 'the built-in owner password no longer works and cannot reset the new one', `${overrideTry.status},${stillNew.status}`);
  const token = stillNew.data.data.token;

  await makeRequest(`/api/users/${staff.id}`, { method: 'PUT', headers: as(token), body: { active: false } });
  const deactivated = await makeRequest('/api/customers', { headers: as(newPass.data.data.token) });
  check(deactivated.status === 401, 'a switched-off account is signed out at once');

  const guesses = [];
  for (let i = 0; i < 7; i += 1) guesses.push((await login('pw.tester@example.test', `wrong-${i}`)).status);
  check(guesses.slice(0, 5).every((s) => s === 401) && guesses[6] === 429, 'password guessing is stopped after 5 tries', guesses.join(','));
  check((await login(ownerEmail, ownerStrong)).status === 200, 'other accounts can still sign in during that lock');

  console.log('\n[Data] Saving at the same moment...');
  const results = await Promise.all(Array.from({ length: 12 }, (_, i) => createCustomer(token, customer(`Parallel ${i}`, `90010000${10 + i}`, 'Karthik Raja'))));
  const ids = results.map((r) => r.data?.data?.customerId).filter(Boolean);
  check(results.every((r) => r.status === 201) && new Set(ids).size === 12, '12 saves at once all succeed with 12 different IDs', results.map((r) => r.status).join(','));
  await Sequence.updateOne({ key: 'customer_id' }, { currentValue: 0 });
  const behind = await createCustomer(token, customer('Counter Behind', '9001000099', 'Karthik Raja'));
  check(behind.status === 201 && !ids.includes(behind.data.data.customerId), 'a counter that fell behind repairs itself', behind.data);

  console.log('\n[Data] Search...');
  const searches = [];
  for (const q of ['(', '+91', '*', 'a[', '\\', '.*']) {
    searches.push((await makeRequest(`/api/customers?search=${encodeURIComponent(q)}`, { headers: as(token) })).status);
    searches.push((await makeRequest(`/api/lost-sales?search=${encodeURIComponent(q)}`, { headers: as(token) })).status);
  }
  check(searches.every((s) => s === 200), 'special characters in search no longer cause errors', searches.join(','));
  const literal = await makeRequest(`/api/customers?search=${encodeURIComponent('.*')}`, { headers: as(token) });
  check(literal.data.data.length === 0, 'search treats ".*" as text, not as "match everything"');

  console.log('\n[Data] Staff only see their own leads...');
  const varun = await addStaff(token, 'Varun', 'varun@example.test', 'Varun-Pass-44');
  await addStaff(token, 'Varun S', 'varuns@example.test', 'VarunS-Pass-55');
  await createCustomer(token, customer('Lead Of Varun', '9002000001', 'Varun'));
  await createCustomer(token, customer('Lead Of Varun With Role', '9002000002', 'Varun (Sales Executive)'));
  await createCustomer(token, customer('Lead Of Varun S', '9002000003', 'Varun S'));
  const mine = await makeRequest('/api/customers?limit=500', { headers: as(varun.token) });
  const names = mine.data.data.map((c) => c.data.customerName).sort();
  check(JSON.stringify(names) === JSON.stringify(['Lead Of Varun', 'Lead Of Varun With Role']), '"Varun" does not see "Varun S" leads', names);
  const myFollow = await makeRequest('/api/followups?tab=all', { headers: as(varun.token) });
  check(myFollow.data.data.every((f) => !/Varun S$/.test(f.customerName)) && myFollow.data.data.length === 2, 'the follow-up list follows the same rule', myFollow.data.data.map((f) => f.customerName));

  // Verify ALL 7 newly secured customer/follow-up endpoints block cross-employee access & admin-only ops
  const otherLead = (await createCustomer(token, customer('Private Lead Of Karthik', '9002000088', 'Karthik Raja'))).data.data;
  const ownLead = (await createCustomer(token, customer('Own Lead Of Varun', '9002000089', 'Varun'))).data.data;
  check((await makeRequest(`/api/customers/${otherLead._id}`, { headers: as(varun.token) })).status === 403, 'employee cannot GET another salesperson customer by id');
  check((await makeRequest(`/api/customers/${otherLead.customerId}`, { headers: as(varun.token) })).status === 403, 'employee cannot GET another salesperson customer by customerId');
  check((await makeRequest(`/api/customers/${ownLead._id}`, { headers: as(varun.token) })).status === 200, 'employee CAN GET their own customer by id');
  check((await makeRequest(`/api/customers/${otherLead._id}`, { method: 'PUT', headers: as(varun.token), body: { data: { customerName: 'Hacked' } } })).status === 403, 'employee cannot PUT another salesperson customer');
  check((await makeRequest(`/api/followups/${otherLead._id}/log`, { method: 'POST', headers: as(varun.token), body: { outcome: 'Call', discussionNotes: 'Snooped' } })).status === 403, 'employee cannot log follow-up on another salesperson customer');
  check((await makeRequest('/api/customers/duplicates', { headers: as(varun.token) })).status === 403, 'employee cannot access /api/customers/duplicates');
  check((await makeRequest('/api/customers/bulk-import', { method: 'POST', headers: as(varun.token), body: { rows: [{ customerName: 'X', phone: '9000000001' }] } })).status === 403, 'employee cannot call /api/customers/bulk-import');
  check((await makeRequest('/api/customers/bulk-update', { method: 'POST', headers: as(varun.token), body: { ids: [otherLead._id], salesperson: 'Varun' } })).status === 403, 'employee cannot call /api/customers/bulk-update');
  check((await makeRequest('/api/customers/merge', { method: 'POST', headers: as(varun.token), body: { primaryId: ownLead._id, duplicateId: otherLead._id } })).status === 403, 'employee cannot call /api/customers/merge');

  // Verify bulk-import reserves IDs atomically, normalizes status, and preserves extra fields on existing docs
  const existingExtra = (await createCustomer(token, customer('Import Merge Target', '9002000077', 'Karthik Raja', { customKeep: 'STAY_SAFE' }))).data.data;
  const biRes = await makeRequest('/api/customers/bulk-import', {
    method: 'POST',
    headers: as(token),
    body: {
      rows: [
        { customerId: existingExtra.customerId, customerName: 'Import Merge Target', phone: '9002000077', status: 'Lost Sale' },
        { customerName: 'Imported Auto ID 1', phone: '9002000078', status: 'Confirmed' },
        { customerName: 'Imported Auto ID 2', phone: '9002000079', status: 'Quotation' },
      ],
    },
  });
  check(biRes.status === 200 && biRes.data.importedCount === 3, 'owner bulk-import succeeds atomically', biRes.data);
  const reFetchedExtra = await Customer.findOne({ customerId: existingExtra.customerId }).lean();
  const reData = reFetchedExtra.data instanceof Map ? Object.fromEntries(reFetchedExtra.data) : reFetchedExtra.data;
  check(reData.customKeep === 'STAY_SAFE' && reData.status === 'Lost', 'bulk-import preserves newer fields and normalizes Lost Sale -> Lost', reData);
  const autoDoc = await Customer.findOne({ 'data.customerName': 'Imported Auto ID 1' }).lean();
  const autoData = autoDoc?.data instanceof Map ? Object.fromEntries(autoDoc.data) : autoDoc?.data;
  check(autoDoc && autoData?.status === 'Order Confirmed', 'bulk-import normalizes Confirmed -> Order Confirmed with unique auto ID', autoData);

  // Verify lost-sale list uses staffNameRegex (matches "(Sales Executive)" suffix)
  await LostSale.create({
    customerName: 'Suffixed Lost Lead',
    phone: '9002000091',
    salesperson: 'Varun (Sales Executive)',
    quoteValue: 50000,
    lostReason: 'Price',
    competitor: 'Rival',
    dateString: '2026-08-20',
  });
  const varunLost = await makeRequest('/api/lost-sales?limit=50', { headers: as(varun.token) });
  check(varunLost.status === 200 && varunLost.data.data.some((x) => x.customerName === 'Suffixed Lost Lead'), 'lost-sales list matches employee name with role suffix');

  console.log('\n[Data] Large lists...');
  const total = await Customer.countDocuments();
  await Customer.insertMany(
    Array.from({ length: 230 }, (_, i) => ({ customerId: `BULK-${String(i + 5000).padStart(6, '0')}`, formVersion: 1, data: customer(`Bulk ${i}`, `91000${String(10000 + i)}`, 'Karthik Raja').data, createdAt: new Date('2026-01-01') }))
  );
  const big = await makeRequest('/api/customers?limit=500&summary=0', { headers: as(token) });
  check(big.data.data.length === total + 230 && !big.data.summary, 'more than 100 customers can be loaded in one page, totals only when asked');
  const seen = new Set();
  const first = await makeRequest('/api/customers?limit=50', { headers: as(token) });
  for (let page = 1; page <= first.data.pagination.pages; page += 1) {
    const res = await makeRequest(`/api/customers?limit=50&page=${page}`, { headers: as(token) });
    res.data.data.forEach((c) => seen.add(c.customerId));
  }
  check(seen.size === total + 230 && Boolean(first.data.summary), 'paging returns every record exactly once, even with equal dates', `${seen.size}/${total + 230}`);

  const raw = (url, headers) =>
    new Promise((resolve, reject) => {
      http.get(`${baseUrl}${url}`, { headers }, (res) => {
        let bytes = 0;
        res.on('data', (d) => (bytes += d.length));
        res.on('end', () => resolve({ status: res.statusCode, etag: res.headers.etag, encoding: res.headers['content-encoding'], bytes }));
      }).on('error', reject);
    });
  const plain = await raw('/api/customers?limit=500&summary=0', as(token));
  const zipped = await raw('/api/customers?limit=500&summary=0', { ...as(token), 'Accept-Encoding': 'gzip' });
  check(zipped.encoding === 'gzip' && zipped.bytes < plain.bytes / 3, `lists are compressed (${(plain.bytes / 1024).toFixed(0)} KB -> ${(zipped.bytes / 1024).toFixed(0)} KB)`);
  const unchanged = await raw('/api/customers?limit=500&summary=0', { ...as(token), 'If-None-Match': plain.etag });
  check(unchanged.status === 304 && unchanged.bytes === 0, 'an unchanged list is answered with an empty "not modified"');
  await createCustomer(token, customer('Changes The List', '9002000009', 'Karthik Raja'));
  const afterChange = await raw('/api/customers?limit=500&summary=0', { ...as(token), 'If-None-Match': plain.etag });
  check(afterChange.status === 200, 'a changed list is sent again');

  console.log('\n[Data] Lost sales...');
  const lostA = (await createCustomer(token, customer('Lost Flow A', '9003000001', 'Karthik Raja'))).data.data;
  const lostCount = () => LostSale.countDocuments({ customerId: lostA.customerId });
  const logLost = await makeRequest(`/api/followups/${lostA._id}/log`, { method: 'POST', headers: as(token), body: { outcome: 'Deal Lost / Postponed', discussionNotes: 'Chose another dealer', statusUpdate: 'Lost' } });
  check(logLost.status === 200 && (await lostCount()) === 1, 'marking a deal lost from a follow-up records the lost sale by itself');
  const detail = await makeRequest('/api/lost-sales', { method: 'POST', headers: as(token), body: { customerId: lostA.customerId, customerRef: lostA._id, customerName: 'Lost Flow A', phone: '9003000001', quoteValue: 150000, salesperson: 'Karthik Raja', lostReason: 'Price too high', competitor: 'Other Dealer', priceDifference: 9000 } });
  const saved = await LostSale.findOne({ customerId: lostA.customerId }).lean();
  check(detail.status < 300 && (await lostCount()) === 1 && saved.competitor === 'Other Dealer' && saved.lostReason === 'Price too high', 'adding the details afterwards updates that entry instead of counting the deal twice', detail.data);
  const lostB = (await createCustomer(token, customer('Same Phone B', '9003000001', 'Karthik Raja'))).data.data;
  await makeRequest(`/api/customers/${lostB._id}`, { method: 'PUT', headers: as(token), body: { data: { ...customer('Same Phone B', '9003000001', 'Karthik Raja').data, status: 'Negotiation' } } });
  check((await lostCount()) === 1, "editing another customer with the same phone keeps the first one's lost-sale record");

  console.log('\n[Data] Backup and restore...');
  await DailyKPI.create({ dateString: '2026-08-17', staffName: 'Karthik Raja', date: new Date('2026-08-17'), salesValue: 12345, ordersCount: 2 });
  const exported = await makeRequest('/api/backup/export', { headers: as(token) });
  const backup = exported.data.data;
  check(exported.status === 200 && backup.data.customers.length === (await Customer.countDocuments()) && backup.data.dailyKpis.length >= 1 && backup.data.lostSales.length >= 1, 'a full backup holds every customer, the KPI history and lost sales');
  check(!/"password"/.test(JSON.stringify(backup)), 'backup files contain no passwords');
  await DailyKPI.deleteMany({});
  await User.deleteOne({ email: 'varuns@example.test' });
  const ownerHashBefore = (await User.findById(owner._id).lean()).password;
  backup.data.users.push({ name: 'Sneaky', email: 'sneaky@example.test', role: 'owner' });
  const restored = await makeRequest('/api/backup/restore', { method: 'POST', headers: as(token), body: backup });
  const back = await User.findOne({ email: 'varuns@example.test' }).lean();
  const sneaky = await User.findOne({ email: 'sneaky@example.test' }).lean();
  check(restored.status === 200 && (await DailyKPI.countDocuments()) >= 1, 'restore brings the daily KPI history back', restored.data);
  check(back && back.active === false && sneaky.role !== 'owner' && sneaky.active === false, 'missing staff return switched off, and a backup file cannot create an owner');
  check((await User.findById(owner._id).lean()).password === ownerHashBefore, 'restore never changes existing passwords');
  const huge = await makeRequest('/api/backup/restore', { method: 'POST', headers: as(token), body: { customers: [], padding: 'x'.repeat(12 * 1024 * 1024) } });
  check(huge.status === 200, 'a backup larger than 10 MB can be restored', huge.status);

  console.log('\n[Data] Automatic daily backup...');
  const { runDailyBackupIfDue } = require('../controllers/backupController');
  const dir = process.env.VASANTHAM_BACKUP_DIR;
  process.env.DISABLE_AUTO_BACKUP = '0';
  const run1 = await runDailyBackupIfDue();
  const run2 = await runDailyBackupIfDue();
  process.env.DISABLE_AUTO_BACKUP = '1';
  const written = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.startsWith('Vasantham_AutoBackup_')) : [];
  check(Boolean(run1?.success) && run2 === null && written.length === 1, 'the server makes one backup a day by itself', { run1, written });
  check(path.resolve(dir).startsWith(path.resolve(require('os').tmpdir())), 'tests wrote only into a temporary folder');

  console.log('\n[Data] Calendar dates use the PC time zone...');
  const { toDateString } = require('../utils/date');
  check(toDateString(new Date(2026, 10, 30, 0, 30)) === '2026-11-30' && toDateString('2026-11-30') === '2026-11-30', 'half past midnight is still the same calendar day');

  console.log('\n[Security] Data wipe...');
  const realKey = process.env.DEV_KEY;
  process.env.DEV_KEY = 'vasantham_dev_secret_wipe_key_2026';
  const published = await makeRequest('/api/settings/wipe-data', { method: 'POST', headers: as(token), body: { devKey: 'vasantham_dev_secret_wipe_key_2026' } });
  process.env.DEV_KEY = realKey;
  check(published.status >= 400 && (await Customer.countDocuments()) > 0, 'the built-in wipe key is not accepted', published.data);

  console.log(`\n  ${passed} security and data checks passed`);
  return { ownerToken: token };
};
