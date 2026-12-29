// Regression checks for wrong input and for the dashboard / KPI calculations. Called by api.test.js (throwaway "_test" database).
const { toDateString } = require('../utils/date');

module.exports = async ({ makeRequest, ownerToken }) => {
  const Customer = require('../models/Customer');
  const User = require('../models/User');
  const DailyKPI = require('../models/DailyKPI');

  let passed = 0;
  const check = (condition, label, detail = '') => {
    if (!condition) throw new Error(`${label}${detail ? ` -> ${typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 400)}` : ''}`);
    passed += 1;
    console.log(`  ✅ ${label}`);
  };
  const call = (token, url, method = 'GET', body, raw = false) => makeRequest(url, { method, headers: { Authorization: `Bearer ${token}` }, body: raw ? undefined : body });
  const mine = (url, method, body) => call(ownerToken, url, method, body);
  const today = toDateString(new Date());
  const daysAgo = (n) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return toDateString(d);
  };
  const lead = (name, phone, extra = {}) => ({
    data: {
      entryDate: today, customerName: name, phone, location: 'Madurai', leadSource: 'Walk-in', salesperson: 'Logic Tester',
      customerType: 'Building Owner', houseStage: 'Plastering', requirement: ['Tiles'], status: 'Newly Contacted', nextFollowUp: '2030-01-01', ...extra,
    },
  });

  console.log('\n[Robustness] Wrong input is refused, never a crash...');
  const owner = await User.findOne({ role: 'owner' }).lean();

  const self = await mine(`/api/users/${owner._id}`, 'DELETE');
  check(self.status === 400 && /cannot delete the account you are signed in with|last owner/i.test(self.data.message), 'an owner cannot delete their own account', self.data);
  const demote = await mine(`/api/users/${owner._id}`, 'PUT', { role: 'employee' });
  const switchOff = await mine(`/api/users/${owner._id}`, 'PUT', { active: false });
  check(demote.status === 400 && switchOff.status === 400 && /one active owner/i.test(demote.data.message), 'the only owner cannot be demoted or switched off', [demote.data, switchOff.data]);
  const stillThere = await User.findById(owner._id).lean();
  check(stillThere && stillThere.role === 'owner' && stillThere.active !== false, 'and is still an active owner afterwards');

  const second = await mine('/api/users', 'POST', { name: 'Second Owner', email: 'second.owner@example.test', password: 'Owner-Pass-5521', role: 'owner' });
  check(second.status === 201 && second.data.data.role === 'owner', 'a second owner can be added');
  const deleteSecond = await mine(`/api/users/${second.data.data._id}`, 'DELETE');
  check(deleteSecond.status === 200, 'with two owners, one may be removed by the other', deleteSecond.data);

  const badIdChecks = [
    ['PUT', '/api/lost-sales/nope', { lostReason: 'x' }], ['POST', '/api/lost-sales/nope/reopen', {}], ['DELETE', '/api/lost-sales/nope'],
    ['DELETE', '/api/kpi/nope'], ['PUT', '/api/users/nope', { name: 'x' }], ['DELETE', '/api/users/nope'], ['GET', '/api/ai-reports/nope'],
  ];
  const statuses = [];
  for (const [method, url, body] of badIdChecks) statuses.push((await mine(url, method, body)).status);
  check(statuses.every((s) => s === 404), 'an id that cannot exist is "not found" (7 routes), not a server error', statuses.join(','));

  const nameObject = await mine('/api/customers', 'POST', lead('x', '9000012345', { customerName: { a: 1 } }));
  const operator = await mine('/api/customers', 'POST', lead('x', '9000012346', { customerName: { $gt: '' } }));
  check(nameObject.status === 400 && operator.status === 400, 'a name that is not plain text is refused', [nameObject.status, operator.status]);
  const strange = await mine('/api/customers', 'POST', lead('Strange Keys', '9000012347', { $where: 'x', 'a.b': 1, __proto__: { x: 1 }, nested: { deep: { deeper: { deepest: 1 } } } }));
  const strangeSaved = strange.data.data && (await Customer.findById(strange.data.data._id).lean());
  const strangeKeys = strangeSaved ? Object.keys(strangeSaved.data) : [];
  check(strange.status === 201 && !strangeKeys.includes('$where') && !strangeKeys.includes('a.b') && !strangeKeys.includes('__proto__'), 'odd field names that could confuse the database are dropped', strangeKeys.join(','));
  check((await mine('/api/customers?search=%00')).status === 200, 'a search containing a null character works');
  check((await mine('/api/customers?search[$gt]=')).status === 400 && (await mine('/api/customers?status[$ne]=x')).status === 400, 'filters that are not plain text are refused');
  check((await mine('/api/customers?sortBy=__proto__&page=abc&limit=zzz')).status === 200, 'odd sorting and paging values fall back to safe ones');
  const importRes = await mine('/api/customers/bulk-import', 'POST', { rows: [null, 1, 'x', [], { customerId: 12345, data: { customerName: 'Imported One', phone: '9000012348' } }, { customerId: { a: 1 }, customerName: 'Imported Two', phone: '9000012349' }] });
  check(importRes.status === 200 && importRes.data.importedCount === 2, 'an import skips broken rows and keeps the good ones', importRes.data);
  const tooMany = await mine('/api/customers/bulk-import', 'POST', { rows: new Array(20001).fill({ customerName: 'x' }) });
  check(tooMany.status === 400, 'an import of more than 20,000 rows is refused');

  const kpiBase = { date: today, staffName: 'Logic Tester' };
  const kpiBad = [
    { ...kpiBase, walkins: { visits: -5 } }, { ...kpiBase, salesValue: 'abc' }, { ...kpiBase, date: 'not-a-date' }, { ...kpiBase, date: '2026-02-31' },
    { ...kpiBase, staffName: { a: 1 } }, { ...kpiBase, followUpsCount: -1 }, { ...kpiBase, walkins: { orders: 1e15 } },
  ];
  const kpiStatuses = [];
  for (const body of kpiBad) kpiStatuses.push((await mine('/api/kpi', 'POST', body)).status);
  check(kpiStatuses.every((s) => s === 400), 'the daily KPI sheet refuses negatives, text, impossible dates and absurd numbers', kpiStatuses.join(','));
  const kpiOk = await mine('/api/kpi', 'POST', { ...kpiBase, date: daysAgo(40), walkins: { visits: 3, quotes: 2, orders: 1 }, salesValue: 1000, ordersCount: 1 });
  check(kpiOk.status === 200 && kpiOk.data.data.dateString === daysAgo(40) && kpiOk.data.data.walkins.visits === 3, 'a valid KPI sheet saves on the date given', kpiOk.data);

  const lostText = await mine('/api/lost-sales', 'POST', { customerName: 'X', quoteValue: 'abc', salesperson: 'K', lostReason: 'Price' });
  const lostDate = await mine('/api/lost-sales', 'POST', { customerName: 'X', quoteValue: 100, salesperson: 'K', lostReason: 'Price', date: 'zzz' });
  const lostObject = await mine('/api/lost-sales', 'POST', { customerName: { a: 1 }, quoteValue: 100, salesperson: 'K', lostReason: 'Price' });
  check([lostText, lostDate, lostObject].every((r) => r.status === 400), 'a lost sale needs a real number, a real date and plain text', [lostText.status, lostDate.status, lostObject.status]);

  const targetBad = [
    { month: 'zzz', showroomTarget: 100 }, { month: '2026-13', showroomTarget: 100 }, { month: today.slice(0, 7), showroomTarget: 100, staffTargets: 'abc' },
    { month: today.slice(0, 7), showroomTarget: 100, staffTargets: [null, 1] }, { month: today.slice(0, 7), showroomTarget: 100, staffTargets: [{ staffName: 'A', target: -5 }] },
  ];
  const targetStatuses = [];
  for (const body of targetBad) targetStatuses.push((await mine('/api/dashboard/targets', 'PUT', body)).status);
  check(targetStatuses.every((s) => s === 400), 'sales targets refuse a wrong month, wrong list or negative amount', targetStatuses.join(','));

  const login = await makeRequest('/api/auth/login', { method: 'POST', body: { username: 'x'.repeat(300000), password: 'y'.repeat(300000) } });
  check(login.status === 400, 'a huge sign-in attempt is refused politely (not a server error)', login.status);
  const userBad = [
    { name: 'T', email: 'has space', password: 'Valid-Pass-77' }, { name: { a: 1 }, email: 't@example.test', password: 'Valid-Pass-77' },
    { name: 'T', email: { $ne: 1 }, password: 'Valid-Pass-77' }, { name: 'T', email: 't@example.test', password: 'Valid-Pass-77', phone: { a: 1 } },
  ];
  const userStatuses = [];
  for (const body of userBad) userStatuses.push((await mine('/api/users', 'POST', body)).status);
  check(userStatuses.every((s) => s === 400), 'staff accounts refuse spaces in the login, and names or numbers that are not text', userStatuses.join(','));

  console.log('\n[Robustness] Settings that would break the app are refused...');
  const sequenceBad = [{ prefix: 'X'.repeat(200) }, { padding: -3 }, { padding: 1e9 }, { step: 0 }, { startValue: 'abc' }, { prefix: '$$/' }, { currentValue: -1 }, { step: 1.5 }];
  const sequenceStatuses = [];
  for (const body of sequenceBad) sequenceStatuses.push((await mine('/api/sequence/customer-id', 'PUT', body)).status);
  check(sequenceStatuses.every((s) => s === 400), 'ID numbering refuses a step of 0, a huge prefix or digit count, and non-numbers (they used to be silently ignored)', sequenceStatuses.join(','));
  const brandingBad = [{ primaryColor: 'red; background:url(x)' }, { logoType: 'image', logoImage: 'javascript:alert(1)' }, { appName: { a: 1 } }, { appName: '' }, { appShortName: '' }, { logoType: 'banana' }, { logoIcon: '<b>' }];
  const brandingStatuses = [];
  for (const body of brandingBad) brandingStatuses.push((await mine('/api/branding', 'PUT', body)).status);
  check(brandingStatuses.every((s) => s === 400), 'branding refuses a colour that is not a hex code, a logo that is not a picture, and empty names', brandingStatuses.join(','));
  check((await mine('/api/branding', 'PUT', { primaryColor: '#2563EB', appName: 'Vasantham Tiles' })).status === 200, 'while a proper change still saves');

  const fieldBad = [
    { name: 'zz1', label: 'Z', type: 'banana' }, { name: '__proto__', label: 'Z', type: 'text' }, { name: 'a b c', label: 'Z', type: 'text' }, { name: 'a.b', label: 'Z', type: 'text' },
    { name: 'zz2', label: 'Z', type: 'number', validation: { min: 'abc' } }, { name: 'zz3', label: 'Z', type: 'text', validation: { pattern: '([' } }, { name: 'zz4', label: 'Z', type: 'select', options: [{ label: 5 }] },
  ];
  const fieldStatuses = [];
  for (const body of fieldBad) fieldStatuses.push((await mine('/api/customer-form/fields', 'POST', body)).status);
  check(fieldStatuses.every((s) => s === 400), 'the form builder refuses unknown types, odd names, broken limits and broken patterns', fieldStatuses.join(','));
  const draft = (await mine('/api/customer-form/draft')).data.data;
  const phoneField = draft.fields.find((f) => f.name === 'phone');
  const nameField = draft.fields.find((f) => f.name === 'customerName');
  const protectedStatuses = [
    (await mine(`/api/customer-form/fields/${phoneField.id}`, 'DELETE')).status,
    (await mine(`/api/customer-form/fields/${nameField.id}`, 'PUT', { name: 'renamed' })).status,
    (await mine(`/api/customer-form/fields/${nameField.id}`, 'PUT', { active: false })).status,
    (await mine(`/api/customer-form/fields/${nameField.id}`, 'PUT', { type: 'number' })).status,
  ];
  check(protectedStatuses.every((s) => s === 400), 'the name, mobile number and status fields cannot be removed, renamed or hidden', protectedStatuses.join(','));
  check((await mine('/api/customer-form/fields/field_does_not_exist', 'DELETE')).status === 404, 'removing a field that is not there says so');
  check((await mine(`/api/customer-form/fields/${nameField.id}`, 'PUT', { label: 'Customer Name Edited' })).status === 200, 'but their labels can still be edited');
  await mine('/api/customer-form/draft', 'DELETE');

  console.log('\n[Calculations] Dashboard and KPI sheet...');
  const staffRes = await mine('/api/users', 'POST', { name: 'Logic Tester', email: 'logic.tester@example.test', password: 'Logic-Pass-4488' });
  check(staffRes.status === 201, 'a test salesperson is added');
  const metrics = async () => (await mine('/api/dashboard/metrics')).data.data;
  const person = (m) => m.salespersonPerformance.find((s) => s.staff === 'Logic Tester');
  const base = person(await metrics());
  check(base && base.sales === 0 && base.quotes === 0, 'they start with nothing');

  await mine('/api/customers', 'POST', lead('Budget Only', '9000020001', { tileBudget: 500000 }));
  let m = await metrics();
  check(person(m).quotes === 0, 'a lead with only a tile budget is NOT counted as a quotation');
  await mine('/api/customers', 'POST', lead('Real Quote', '9000020002', { status: 'Quotation', quotationValue: 100000 }));
  m = await metrics();
  check(person(m).quotes === 1, 'a lead with a quotation is');

  const quotedLead = (await mine('/api/customers', 'POST', lead('Will Confirm', '9000020003', { status: 'Quotation', quotationValue: 100000 }))).data.data;
  await mine(`/api/customers/${quotedLead._id}`, 'PUT', { data: { status: 'Order Confirmed', orderValue: 100000 } });
  m = await metrics();
  check(person(m).sales === 100000 && person(m).orders === 1, 'a confirmed order counts for its salesperson', person(m));
  await mine('/api/kpi', 'POST', { date: today, staffName: 'Logic Tester', walkins: { visits: 2, quotes: 2, orders: 1 }, ordersCount: 1, salesValue: 100000 });
  m = await metrics();
  check(person(m).sales === 100000 && person(m).orders === 1, 'the same sale in the KPI sheet is not added a second time', person(m));
  await mine('/api/kpi', 'POST', { date: today, staffName: 'Logic Tester', walkins: { visits: 2, quotes: 2, orders: 2 }, ordersCount: 2, salesValue: 250000 });
  m = await metrics();
  check(person(m).sales === 250000 && person(m).orders === 2, 'if the KPI sheet shows more than the CRM, the larger figure is used (same rule as the showroom total)', person(m));

  await mine('/api/customers', 'POST', lead('Odd Name Lead', '9000020004', { salesperson: 'logic   TESTER (Sales)', status: 'Quotation', quotationValue: 5000 }));
  m = await metrics();
  check(person(m).quotes === 3, 'a salesperson written with other capitals, extra spaces or a role in brackets is still matched');

  await Customer.collection.insertOne({ customerId: 'CUS-LEGACY1', formVersion: 1, status: 'Lost Sale', data: { customerName: 'Old Lost', phone: '9000020005', status: 'Lost Sale', entryDate: today, quotationValue: 77777, salesperson: 'Logic Tester' }, createdAt: new Date(), updatedAt: new Date() });
  m = await metrics();
  check(!m.statusBreakdown.some((s) => /lost/i.test(s.status)) && !m.topOpportunities.some((o) => o.customerId === 'CUS-LEGACY1'), 'an older record whose status says "Lost Sale" is not an open deal');
  await Customer.deleteOne({ customerId: 'CUS-LEGACY1' });

  console.log('\n[Calculations] Which orders belong to which day...');
  const fill = async (date) => (await mine(`/api/kpi/auto-fill?date=${date}&staffName=${encodeURIComponent('Logic Tester')}`)).data.data.autoValues;
  const before = await fill(today);

  const oldOrder = await Customer.create({
    customerId: 'CUS-OLDORDER', formVersion: 1, status: 'Order Confirmed',
    data: { customerName: 'Old Order', phone: '9000030001', status: 'Order Confirmed', entryDate: daysAgo(10), orderValue: 55555, salesperson: 'Logic Tester' },
  });
  const stamped = await Customer.findById(oldOrder._id).lean();
  check(stamped.data.orderDate === daysAgo(10), 'a record typed in afterwards keeps the date of its visit as the order date', stamped.data.orderDate);
  // Pre-stamp records must keep their historical fallback even after an unrelated edit.
  await Customer.collection.updateOne({ _id: oldOrder._id }, { $unset: { 'data.orderDate': 1 } });
  await mine(`/api/customers/${oldOrder._id}`, 'PUT', { data: { location: 'Edited today' } });
  let after = await fill(today);
  check(after.ordersCount === before.ordersCount && after.salesValue === before.salesValue, 'editing an old order today does not make it a new order today', { before, after });
  const onItsDay = await fill(daysAgo(10));
  check(onItsDay.ordersCount === 1 && onItsDay.salesValue === 55555, 'it still counts on the day it was confirmed');

  const quotation = (await mine('/api/customers', 'POST', lead('Confirmed Today', '9000030002', { status: 'Quotation', quotationValue: 80000, entryDate: daysAgo(5) }))).data.data;
  check(!(await Customer.findById(quotation._id).lean()).data.orderDate, 'a quotation has no order date');
  await mine(`/api/customers/${quotation._id}`, 'PUT', { data: { status: 'Order Confirmed', orderValue: 80000 } });
  check((await Customer.findById(quotation._id).lean()).data.orderDate === today, 'confirming a lead stamps today as the order date');
  after = await fill(today);
  check(after.ordersCount === before.ordersCount + 1 && after.salesValue === before.salesValue + 80000, 'and it counts as an order today', { before, after });
  await mine(`/api/customers/${quotation._id}`, 'PUT', { data: { status: 'Quotation' } });
  check(!(await Customer.findById(quotation._id).lean()).data.orderDate, 'if the order is reopened the order date is removed');
  after = await fill(today);
  check(after.ordersCount === before.ordersCount, 'and it no longer counts');

  const beforeFollow = await fill(today);
  await Customer.create({
    customerId: 'CUS-FOLLOWS', formVersion: 1, status: 'Follow-up',
    data: { customerName: 'Many Follow-ups', phone: '9000030003', status: 'Follow-up', entryDate: daysAgo(30), followUpCount: 8, lastFollowUp: today, salesperson: 'Logic Tester' },
  });
  after = await fill(today);
  check(after.followUpsCount === beforeFollow.followUpsCount + 1, 'a lead followed up today counts once, not as its lifetime total of 8', { before: beforeFollow.followUpsCount, after: after.followUpsCount });

  const shiftDay = '2019-10-12';
  const bills = [];
  for (const [name, amount] of [['Shift A', 24000], ['Shift B', 76000]]) {
    bills.push(await Customer.create({
      customerId: 'SHIFT-' + amount, formVersion: 1, status: 'Order Confirmed',
      data: { entryDate: '2019-09-20', orderDate: shiftDay, orderValue: amount, salesperson: name, status: 'Order Confirmed' },
    }));
  }
  const shift = async (staffName, salesValue) => {
    const result = await mine('/api/kpi', 'POST', { staffName, date: shiftDay, salesValue, ordersCount: salesValue ? 1 : 0 });
    check(result.status === 200, 'saved shift ' + staffName, result.data);
  };
  const verifyDay = async (expected, count) => {
    const read = async path => (await mine('/api/' + path)).data.data;
    const day = (await read('kpi/day-performance?date=' + shiftDay)).kpi;
    const trend = (await read('kpi/daily-trends?month=2019-10')).trends[11];
    const summary = (await read('kpi/summary?month=2019-10')).summary;
    const dashboard = (await read('dashboard/metrics?month=2019-10')).kpi;
    const annual = (await read('dashboard/yearly?year=2019')).months[9];
    const target = await read('dashboard/target-progress?month=2019-10');
    check([day.salesValue, trend.salesValue, summary.totalSalesValue, dashboard.actualSales, annual.sales, target.actualSales]
      .every(v => v === expected) && [day.ordersCount, trend.ordersCount, summary.totalOrdersCount, dashboard.orders, annual.orders]
      .every(v => v === count), 'all booking totals agree at ' + expected, { day, trend, summary, dashboard, annual });
  };
  await shift('Shift A', 24000);
  await verifyDay(100000, 2);
  await shift('Shift A', 30000);
  await verifyDay(106000, 2);
  await shift('Shift A', 0);
  await verifyDay(76000, 1);
  await shift('Showroom Team', 40000);
  await verifyDay(40000, 1);
  const ids = bills.map(b => String(b._id));
  const batch = (ids, nextFollowUp) => mine('/api/customers/bulk-update', 'POST', { ids, nextFollowUp });
  const oversized = await batch([...ids, ...Array.from({ length: 199 }, (_, n) => 'additional-' + n)], '2028-02-29');
  check(oversized.status === 400 && /201/.test(oversized.data.message) &&
    !(await Customer.findById(ids[0]).lean()).data.nextFollowUp, 'reject oversized batches before any writes');
  for (const day of ['2027-02-31', '2027-02-29', '2028-04-31', '2027-01-01T00:00:00Z']) {
    check((await batch(ids, day)).status === 400, 'strict bulk calendar day ' + day);
  }
  check((await batch(ids, '2028-02-29')).data.updatedCount === 2, 'valid leap day batch');
  await Customer.deleteMany({ _id: { $in: ids } });
  await DailyKPI.deleteMany({ dateString: shiftDay });

  console.log('\n[Calculations] KPI trends and summary when only some people have a saved sheet...');
  const trendOrder = await mine('/api/customers', 'POST', lead('Trend Order', '9000040001', { salesperson: 'Trend Tester', status: 'Order Confirmed', orderValue: 90000, quotationValue: 90000 }));
  check(trendOrder.status === 201, 'a confirmed order for a person with no KPI sheet is saved');
  const trends = (await mine('/api/kpi/daily-trends?staffName=' + encodeURIComponent('Trend Tester'))).data.data.trends;
  const todayRow = trends.find((t) => t.date === today);
  check(todayRow && todayRow.visits === 1 && todayRow.ordersCount === 1 && todayRow.salesValue === 90000, 'the daily trend shows that order and its sales (it used to show zero for any day without a saved sheet)', todayRow);

  await mine('/api/kpi', 'POST', { date: today, staffName: 'Trend A', walkins: { visits: 5, quotes: 2, orders: 1 }, ordersCount: 1, salesValue: 1000 });
  await mine('/api/customers', 'POST', lead('Trend B Lead', '9000040002', { salesperson: 'Trend B', status: 'Quotation', quotationValue: 30000, followUpCount: 8 }));
  const summaryB = (await mine('/api/kpi/summary?staffName=' + encodeURIComponent('Trend B'))).data.data.summary;
  check(summaryB.totalVisits === 1 && summaryB.totalQuotes === 1, "one person's saved sheet no longer hides a colleague's leads", summaryB);
  check(summaryB.totalFollowUps === 1, 'and a lead with 8 follow-ups in its history is one first contact, not 8', summaryB.totalFollowUps);
  const summaryAll = (await mine('/api/kpi/summary')).data.data.summary;
  check(summaryAll.totalVisits >= 6, 'the showroom total includes both the saved sheet and the colleague without one', summaryAll.totalVisits);
  const noBudgetQuote = await mine('/api/customers', 'POST', lead('Budget Lead', '9000040003', { salesperson: 'Trend C', tileBudget: 400000 }));
  const summaryC = (await mine('/api/kpi/summary?staffName=' + encodeURIComponent('Trend C'))).data.data.summary;
  check(noBudgetQuote.status === 201 && summaryC.totalVisits === 1 && summaryC.totalQuotes === 0, 'a lead with only a tile budget is not a quotation in the KPI summary either', summaryC);
  await DailyKPI.deleteMany({ staffName: 'Trend A' });

  console.log('\n[Access] Salespeople stay within their own figures...');
  const signIn = async (email, password) => (await makeRequest('/api/auth/login', { method: 'POST', body: { email, password } })).data.data.token;
  const addPerson = async (name, email, extra = {}) => {
    const r = await mine('/api/users', 'POST', { name, email, password: 'Scoped-Pass-8811', ...extra });
    if (r.status !== 201) throw new Error('could not add ' + name + ': ' + JSON.stringify(r.data));
    return signIn(email, 'Scoped-Pass-8811');
  };
  const alpha = await addPerson('Scoped Alpha', 'scoped.alpha@example.test');
  const beta = await addPerson('Scoped Beta', 'scoped.beta@example.test');
  const manager = await addPerson('Scoped Manager', 'scoped.manager@example.test', { allowedMenus: ['kpi', 'customers'] });
  await mine('/api/kpi', 'POST', { date: today, staffName: 'Scoped Beta', walkins: { visits: 7, quotes: 3, orders: 1 }, ordersCount: 1, salesValue: 70000 });

  const alphaSummary = (await call(alpha, '/api/kpi/summary')).data.data;
  check(alphaSummary.summary.totalVisits === 0 && !alphaSummary.staffLeaderboard.some((r) => r.staffName === 'Scoped Beta'), "a salesperson's KPI summary does not include a colleague's figures", alphaSummary.summary);
  const alphaPeek = (await call(alpha, '/api/kpi/summary?staffName=' + encodeURIComponent('Scoped Beta'))).data.data;
  const alphaList = (await call(alpha, '/api/kpi?date=' + today)).data.data;
  check(alphaPeek.summary.totalVisits === 0 && !alphaList.some((r) => r.staffName === 'Scoped Beta'), 'asking for a colleague by name changes nothing');
  const alphaSave = await call(alpha, '/api/kpi', 'POST', { date: today, staffName: 'Scoped Beta', walkins: { visits: 99 }, salesValue: 1 });
  const betaSheet = await DailyKPI.findOne({ staffName: 'Scoped Beta', dateString: today }).lean();
  const alphaSheet = await DailyKPI.findOne({ staffName: 'Scoped Alpha', dateString: today }).lean();
  check(alphaSave.status === 200 && betaSheet.walkins.visits === 7 && alphaSheet && alphaSheet.walkins.visits === 99, "a salesperson cannot overwrite a colleague's sheet: it is saved under their own name", { beta: betaSheet.walkins, alpha: alphaSheet?.walkins });
  const managerSummary = (await call(manager, '/api/kpi/summary')).data.data;
  check(managerSummary.staffLeaderboard.some((r) => r.staffName === 'Scoped Beta'), 'someone given the KPI menu does see the whole team');

  check((await call(alpha, '/api/dashboard/metrics')).status === 403 && (await mine('/api/dashboard/metrics')).status === 200, "the showroom dashboard figures are for the owner, admins and people given the Dashboard menu");
  check((await call(alpha, '/api/sequence/customer-id', 'PUT', { prefix: 'HACK-' })).status === 403, 'a salesperson cannot change how customer IDs are numbered');
  check((await mine('/api/sequence/customer-id', 'PUT', { prefix: 'CUS-' })).status === 200, 'the owner still can');

  const lostRes = await mine('/api/lost-sales', 'POST', { customerName: 'Beta Lost Deal', quoteValue: 42000, salesperson: 'Scoped Beta', lostReason: 'Price too high', competitor: 'Rival Tiles' });
  check(lostRes.status === 201, 'a lost sale is recorded for one salesperson');
  const lostId = lostRes.data.data._id;
  const month = today.slice(0, 7);
  const alphaLost = (await call(alpha, '/api/lost-sales/analytics?month=' + month)).data.data;
  const betaLost = (await call(beta, '/api/lost-sales/analytics?month=' + month)).data.data;
  check(alphaLost.totalLostDeals === 0 && betaLost.totalLostDeals === 1 && betaLost.totalLostValue === 42000, 'lost-sale analytics show a salesperson only their own deals', { alpha: alphaLost.totalLostDeals, beta: betaLost.totalLostDeals });
  const editByOther = await call(alpha, '/api/lost-sales/' + lostId, 'PUT', { lostReason: 'Changed by someone else' });
  const reopenByOther = await call(alpha, '/api/lost-sales/' + lostId + '/reopen', 'POST', { winBackNotes: 'x' });
  check(editByOther.status === 403 && reopenByOther.status === 403, "one salesperson cannot change or reopen another's lost sale", [editByOther.status, reopenByOther.status]);

  const lostBefore = (await mine('/api/lost-sales/analytics?month=' + month)).data.data.totalLostDeals;
  const reopened = await call(beta, '/api/lost-sales/' + lostId + '/reopen', 'POST', { winBackNotes: 'Customer came back' });
  const lostAfter = (await mine('/api/lost-sales/analytics?month=' + month)).data.data.totalLostDeals;
  check(reopened.status === 200 && lostAfter === lostBefore - 1, 'a deal that is won back stops counting as lost', { lostBefore, lostAfter });
  const dash = (await mine('/api/dashboard/metrics')).data.data;
  check(dash.lostSalesSummary.totalLostDeals === lostAfter, 'the dashboard agrees with the lost-sales analytics');

  const dateBad = [
    ['/api/kpi/summary?month=bad', 400], ['/api/kpi/summary?month=(((', 400], ['/api/kpi?date=bad', 400], ['/api/kpi/auto-fill?date=2026-02-31', 400],
    ['/api/kpi/daily-trends?month=2026-13', 400], ['/api/lost-sales/analytics?month=(((', 400], ['/api/lost-sales?startDate=zzz&endDate=zzz', 400],
    ['/api/kpi/summary?month=' + month, 200], ['/api/lost-sales/analytics?month=' + month, 200],
  ];
  const dateStatuses = [];
  for (const [url] of dateBad) dateStatuses.push((await mine(url)).status);
  check(dateBad.every(([, want], i) => dateStatuses[i] === want), 'a wrong date or month in a report address is refused with a message (it used to crash or match everything)', dateStatuses.join(','));
  await DailyKPI.deleteMany({ staffName: { $in: ['Scoped Alpha', 'Scoped Beta', 'Trend A'] } });

  console.log('\n[Limits] Amounts and what a lost-sale update may change...');
  const huge = await mine('/api/customers', 'POST', lead('Huge Value', '9000050001', { quotationValue: 1e30 }));
  const infinite = await mine('/api/customers', 'POST', lead('Infinite Value', '9000050002', { quotationValue: 'Infinity' }));
  check(huge.status === 400 && infinite.status === 400, 'an absurd amount (more than 10,000,000,000) is refused instead of breaking every total', [huge.status, infinite.status]);
  check((await mine('/api/lost-sales', 'POST', { customerName: 'Huge Lost', quoteValue: 1e30, salesperson: 'K', lostReason: 'Price' })).status === 400, 'and so is a lost sale of that size');

  const lostForUpdate = (await mine('/api/lost-sales', 'POST', { customerName: 'Update Me', quoteValue: 1000, salesperson: 'Scoped Beta', lostReason: 'Price' })).data.data;
  const sneaky = await mine('/api/lost-sales/' + lostForUpdate._id, 'PUT', { notes: 'Edited note', createdBy: { name: 'Someone Else' }, __v: 99, customerRef: '000000000000000000000001' });
  const afterSneaky = await require('../models/LostSale').findById(lostForUpdate._id).lean();
  check(sneaky.status === 200 && afterSneaky.notes === 'Edited note' && afterSneaky.status === 'lost' && afterSneaky.createdBy?.name !== 'Someone Else' && !afterSneaky.customerRef, 'a lost-sale update changes the details but not who recorded it or what it is linked to', { status: afterSneaky.status, by: afterSneaky.createdBy });
  const badUpdate = [{ quoteValue: -5 }, { quoteValue: 'abc' }, { customerName: { a: 1 } }, { lostReason: '   ' }, { date: 'zzz' }, { products: 'Tile' }];
  const badUpdateStatuses = [];
  for (const body of badUpdate) badUpdateStatuses.push((await mine('/api/lost-sales/' + lostForUpdate._id, 'PUT', body)).status);
  check(badUpdateStatuses.every((x) => x === 400), 'a lost-sale update with a negative or text amount, a blank reason or a wrong date is refused', badUpdateStatuses.join(','));
  const okUpdate = await mine('/api/lost-sales/' + lostForUpdate._id, 'PUT', { quoteValue: 2500, lostReason: 'Delivery time', competitor: 'Rival Tiles', date: today });
  check(okUpdate.status === 200 && okUpdate.data.data.quoteValue === 2500, 'while a proper edit saves', okUpdate.data);
  await require('../models/LostSale').deleteMany({ customerName: { $in: ['Update Me', 'Beta Lost Deal'] } });

  console.log(`\n[Robustness] ${passed} robustness and calculation checks passed`);
  await Customer.deleteMany({ customerId: { $in: ['CUS-OLDORDER', 'CUS-FOLLOWS'] } });
  await DailyKPI.deleteMany({ staffName: 'Logic Tester' });
  return { passed };
};
