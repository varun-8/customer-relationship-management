// Checks for referrers, commission and payments. Called by api.test.js, against the throwaway "_test" database.
const { computeAmount, normalizeRule } = require('../utils/commission');

module.exports = async ({ makeRequest, ownerToken }) => {
  const Customer = require('../models/Customer');
  const Referrer = require('../models/Referrer');
  const Commission = require('../models/Commission');
  const Payout = require('../models/Payout');
  const LostSale = require('../models/LostSale');
  const SystemSetting = require('../models/SystemSetting');

  let passed = 0;
  const check = (condition, label, detail = '') => {
    if (!condition) throw new Error(`${label}${detail ? ` -> ${typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 400)}` : ''}`);
    passed += 1;
    console.log(`  ✅ ${label}`);
  };
  const as = (token) => ({ Authorization: `Bearer ${token}` });
  const call = (token, url, method = 'GET', body) => makeRequest(url, { method, headers: as(token), body });
  const login = (email, password) => makeRequest('/api/auth/login', { method: 'POST', body: { email, password } });
  const addStaff = async (name, email, extra = {}) => {
    const res = await call(ownerToken, '/api/users', 'POST', { name, email, password: 'Referral-Pass-91', ...extra });
    if (res.status !== 201) throw new Error(`could not create ${name}: ${JSON.stringify(res.data)}`);
    return (await login(email, 'Referral-Pass-91')).data.data.token;
  };
  const lead = (name, phone, salesperson, extra = {}) => ({
    data: {
      entryDate: '2026-08-17', customerName: name, phone, location: 'Madurai', leadSource: 'Architect', salesperson,
      customerType: 'Building Owner', houseStage: 'Plastering', requirement: ['Tiles'], quotationValue: 150000,
      status: 'Quotation', nextFollowUp: '2026-08-25', ...extra,
    },
  });
  const commissionOf = (customer) => Commission.findOne({ customerRef: customer._id }).lean();
  const detail = async (code) => (await call(ownerToken, `/api/referrers/${code}`)).data.data;

  console.log('\n[Commission] The calculator...');
  check(computeAmount(100000, { mode: 'percent', rate: 2 }) === 2000, '2% of 1,00,000 is 2,000');
  check(computeAmount(94950, { mode: 'percent', rate: 2.5 }) === 2373.75, 'a percentage keeps paise (2.5% of 94,950 = 2,373.75)');
  check(computeAmount(0.1 * 3, { mode: 'percent', rate: 10 }) === 0.03, 'tiny floating point errors are rounded away');
  check(computeAmount(50000, { mode: 'flat', rate: 750 }) === 750, 'a flat rate pays the same on any order');
  check(computeAmount(0, { mode: 'flat', rate: 750 }) === 0, 'no order value, no commission');
  check(computeAmount(100000, { mode: 'percent', rate: 5, cap: 3000 }) === 3000, 'the cap limits what one order earns');
  check(computeAmount(40000, { mode: 'percent', rate: 5 }, { minOrderValue: 50000 }) === 0, 'orders below the minimum earn nothing');
  const slabs = { mode: 'slab', rate: 0, slabs: [{ from: 0, mode: 'percent', rate: 1 }, { from: 100000, mode: 'percent', rate: 2 }, { from: 500000, mode: 'flat', rate: 20000 }] };
  check(computeAmount(99999, slabs) === 999.99 && computeAmount(100000, slabs) === 2000 && computeAmount(750000, slabs) === 20000, 'value bands pick the right rate at their edges');
  const bad = [{ mode: 'percent', rate: 150 }, { mode: 'percent', rate: -1 }, { mode: 'weird', rate: 1 }, { mode: 'slab', slabs: [] }, { mode: 'flat', rate: 'abc' }];
  check(bad.every((rule) => { try { normalizeRule(rule); return false; } catch (e) { return true; } }), 'impossible rates are refused');

  console.log('\n[Commission] Who can do what...');
  const staffToken = await addStaff('Counter Staff', 'counter.staff@example.test');
  const managerToken = await addStaff('Menu Manager', 'menu.manager@example.test', { allowedMenus: ['customers', 'followups', 'referrers'] });

  const none = await call(staffToken, '/api/referrers');
  check(none.status === 403, 'staff without the Referrers menu cannot see the list or any money', none.status);
  const opts = await call(staffToken, '/api/referrers/options');
  check(opts.status === 200 && Array.isArray(opts.data.data.referrers) && !JSON.stringify(opts.data).includes('rule'), 'staff can still pick from the referrers (names only, no rates)');

  const quick = await call(staffToken, '/api/referrers', 'POST', { name: 'Ravi Mason', phone: '98765 43210', type: 'Mason' });
  check(quick.status === 201 && quick.data.data.verified === false && /^REF-\d{4}$/.test(quick.data.data.code), 'a salesperson can add a referrer, who then waits for the owner', quick.data);
  const dup = await call(staffToken, '/api/referrers', 'POST', { name: 'Ravi M', phone: '+91 9876543210' });
  check(dup.status === 409 && dup.data.existing?.code === quick.data.data.code, 'the same mobile number is not added twice (even typed differently)', dup.data);
  const short = await call(staffToken, '/api/referrers', 'POST', { name: 'No Phone', phone: '12345' });
  check(short.status === 400, 'a short mobile number is refused');

  const arch = await call(ownerToken, '/api/referrers', 'POST', { name: 'Er. Anand Kumar', phone: '9444400001', type: 'Architect', firm: 'Anand Designs' });
  check(arch.status === 201 && arch.data.data.verified === true, 'an owner adds a referrer who is confirmed at once', arch.data);
  const A = arch.data.data.code;
  const R = quick.data.data.code;

  const both = await Promise.all([1, 2, 3, 4, 5].map((i) => call(ownerToken, '/api/referrers', 'POST', { name: `Parallel ${i}`, phone: `95000000${i}0`, type: 'Engineer' })));
  const codes = both.map((r) => r.data?.data?.code);
  check(codes.every(Boolean) && new Set(codes).size === 5, 'five referrers added at the same moment all get different codes', codes.join(','));

  const manager = await call(managerToken, '/api/referrers');
  check(manager.status === 200 && !JSON.stringify(manager.data).includes('"rule"'), 'someone given the menu can read the list, without the rates', { status: manager.status, body: manager.data });
  const mgrRule = await call(managerToken, `/api/referrers/${A}`, 'PUT', { rule: { mode: 'percent', rate: 50 } });
  const mgrApprove = await call(managerToken, '/api/referrers/commissions/approve', 'POST', { referrerCode: A });
  const mgrSettings = await call(managerToken, '/api/referrers/settings', 'PUT', { enabled: false });
  const mgrPay = await call(managerToken, `/api/referrers/${A}/payouts`, 'POST', { amount: 100 });
  check([mgrRule, mgrApprove, mgrSettings, mgrPay].every((r) => r.status === 403), 'only the owner or an admin can change rates, approve commission or record payments', [mgrRule, mgrApprove, mgrSettings, mgrPay].map((r) => r.status).join());
  const mgrEdit = await call(managerToken, `/api/referrers/${A}`, 'PUT', { area: 'Anna Nagar' });
  check(mgrEdit.status === 200, 'but they can fix basic details');

  console.log('\n[Commission] Rates and the lead form...');
  const settingsRes = await call(ownerToken, '/api/referrers/settings', 'PUT', { defaults: { Architect: { mode: 'percent', rate: 2 }, Mason: { mode: 'flat', rate: 500 } }, fallback: { mode: 'percent', rate: 1 } });
  check(settingsRes.status === 200, 'the owner sets the default rates', settingsRes.data);
  const badSettings = await call(ownerToken, '/api/referrers/settings', 'PUT', { defaults: { Architect: { mode: 'percent', rate: 500 } } });
  check(badSettings.status === 400 && /100/.test(badSettings.data.message), 'a rate above 100% is refused with a clear message', badSettings.data);

  const form = await call(ownerToken, '/api/customer-form');
  const refField = form.data.data.fields.find((f) => f.name === 'referrer');
  check(refField && refField.type === 'select' && refField.options.some((o) => o.value === A), 'the lead form offers a "Referred By" list');
  const order = form.data.data.fields.map((f) => f.name);
  check(order.indexOf('referrer') === order.indexOf('leadSource') + 1, 'it sits right after Lead Source');
  const stored = await require('../models/CustomerForm').findOne({ status: 'published' }).lean();
  check(!stored.fields.some((f) => f.name === 'referrer'), 'the stored form versions are left untouched');

  console.log('\n[Commission] An order from start to finish...');
  const refused = await call(ownerToken, '/api/customers', 'POST', lead('Wrong Ref', '9111100001', 'Counter Staff', { referrer: 'REF-9999' }));
  check(refused.status === 400, 'a referrer that does not exist is refused', refused.data);

  const created = await call(staffToken, '/api/customers', 'POST', lead('Meenakshi Residence', '9111100002', 'Counter Staff', { referrer: A }));
  check(created.status === 201, 'a salesperson saves a lead with a referrer', created.data);
  const cust = created.data.data;
  check((await commissionOf(cust)) === null, 'a quotation earns nothing yet');
  let d = await detail(A);
  check(d.referrer.leads === 1 && d.referrer.orders === 0 && d.leads[0].name === 'Meenakshi Residence', 'the referrer shows the lead they brought');

  const confirm = await call(ownerToken, `/api/customers/${cust._id}`, 'PUT', { data: { status: 'Order Confirmed', orderValue: 100000 } });
  check(confirm.status === 200, 'the order is confirmed', confirm.data);
  let c = await commissionOf(cust);
  check(c && c.status === 'pending' && c.amount === 2000 && c.referrerCode === A && c.rule.source === 'type', 'commission is worked out (2% of 1,00,000) and waits for approval', c);
  d = await detail(A);
  check(d.referrer.orders === 1 && d.referrer.pending === 2000 && d.referrer.owed === 0 && d.referrer.earned === 2000, 'earned shows 2,000 and nothing is owed until it is approved');

  await call(ownerToken, `/api/customers/${cust._id}`, 'PUT', { data: { orderValue: 150000 } });
  c = await commissionOf(cust);
  check(c.amount === 3000 && c.orderValue === 150000 && c.history.some((h) => h.action === 'value changed'), 'editing the order value updates the commission and records why', c.history);

  const staffApprove = await call(staffToken, '/api/referrers/commissions/approve', 'POST', { ids: [String(c._id)] });
  check(staffApprove.status === 403, 'staff cannot approve commission');
  const approve = await call(ownerToken, '/api/referrers/commissions/approve', 'POST', { ids: [String(c._id)] });
  check(approve.status === 200 && approve.data.approved === 1 && approve.data.total === 3000, 'the owner approves it', approve.data);
  d = await detail(A);
  check(d.referrer.owed === 3000 && d.referrer.pending === 0, 'now the showroom owes 3,000');

  console.log('\n[Commission] Payments...');
  const p1 = await call(ownerToken, `/api/referrers/${A}/payouts`, 'POST', { amount: 1000, mode: 'upi', reference: 'UPI-1' });
  check(p1.status === 201 && p1.data.owed === 2000, 'paying 1,000 leaves 2,000 owed', p1.data);
  const staffPay = await call(staffToken, `/api/referrers/${A}/payouts`, 'POST', { amount: 10 });
  check(staffPay.status === 403, 'staff cannot record payments');
  for (const amount of [0, -5, 'abc']) {
    const r = await call(ownerToken, `/api/referrers/${A}/payouts`, 'POST', { amount });
    check(r.status === 400, `a payment of ${JSON.stringify(amount)} is refused`);
  }
  const noReason = await call(ownerToken, `/api/referrers/payouts/${p1.data.data._id}/void`, 'POST', {});
  check(noReason.status === 400, 'cancelling a payment needs a reason');
  const voided = await call(ownerToken, `/api/referrers/payouts/${p1.data.data._id}/void`, 'POST', { reason: 'Entered twice by mistake' });
  d = await detail(A);
  check(voided.status === 200 && d.referrer.paid === 0 && d.referrer.owed === 3000 && d.payouts.length === 1 && d.payouts[0].voided, 'a cancelled payment stays on record but no longer counts as paid');
  await call(ownerToken, `/api/referrers/${A}/payouts`, 'POST', { amount: 3000, mode: 'cash' });
  d = await detail(A);
  check(d.referrer.owed === 0 && d.referrer.paid === 3000, 'paying the full amount settles it');

  console.log('\n[Commission] Changes after approval...');
  await call(ownerToken, `/api/customers/${cust._id}`, 'PUT', { data: { orderValue: 200000 } });
  c = await commissionOf(cust);
  d = await detail(A);
  check(c.amount === 4000 && c.status === 'approved' && c.needsReview === true && d.referrer.owed === 1000, 'a bigger order after approval is flagged for review and the balance follows', { c, owed: d.referrer.owed });
  const noNote = await call(ownerToken, `/api/referrers/commissions/${c._id}/amount`, 'PUT', { amount: 3500 });
  check(noNote.status === 400, 'overriding an amount needs a reason');
  const manual = await call(ownerToken, `/api/referrers/commissions/${c._id}/amount`, 'PUT', { amount: 3500, note: 'Agreed special rate' });
  c = await commissionOf(cust);
  check(manual.status === 200 && c.amount === 3500 && c.manualAmount === 3500 && c.rule.source === 'manual' && c.needsReview === false, 'the owner can set a special amount, with a reason on record');
  await call(ownerToken, `/api/customers/${cust._id}`, 'PUT', { data: { orderValue: 300000 } });
  c = await commissionOf(cust);
  check(c.amount === 3500, 'a special amount is not overwritten when the order changes');
  await call(ownerToken, `/api/referrers/commissions/${c._id}/amount`, 'PUT', { amount: null, note: 'Back to normal rate' });
  c = await commissionOf(cust);
  check(c.manualAmount === null && c.amount === 6000, 'it can be put back on the normal rate');

  await call(ownerToken, `/api/customers/${cust._id}`, 'PUT', { data: { status: 'Quotation' } });
  c = await commissionOf(cust);
  d = await detail(A);
  check(c.status === 'cancelled' && d.referrer.orders === 0 && d.referrer.owed === -3000, 'if the order is reopened the commission is cancelled and the overpayment is visible', { status: c.status, owed: d.referrer.owed });
  await call(ownerToken, `/api/customers/${cust._id}`, 'PUT', { data: { status: 'Order Confirmed', orderValue: 100000 } });
  c = await commissionOf(cust);
  check(c.status === 'pending' && c.amount === 2000 && c.history.some((h) => h.action === 'reopened'), 'confirming again brings it back, waiting for approval');

  console.log('\n[Commission] Other ways an order changes...');
  const { toDateString } = require('../utils/date');
  const today = toDateString(new Date());
  const bookingMonth = today.slice(0, 7);
  const visitMonth = (Number(today.slice(0, 4)) - 1) + '-03';
  const second = (await call(ownerToken, '/api/customers', 'POST', lead('Follow-up Route', '9111100003', 'Counter Staff', { referrer: A, entryDate: visitMonth + '-17', nextFollowUp: '2027-03-18' }))).data.data;
  const logPath = `/api/followups/${second._id}/log`;
  // Use a month without manual KPI overrides from the security fixtures.
  const get = async (url) => (await call(ownerToken, url)).data.data;
  const metrics = async () => (await get('/api/dashboard/metrics?month=' + visitMonth)).kpi;
  const booking = () => get('/api/dashboard/metrics?month=' + bookingMonth);
  const daily = async () => (await get('/api/kpi/auto-fill?date=' + today)).autoValues;
  const bookingBefore = await booking();
  const dayBefore = await daily();
  const metricsBefore = await metrics();
  for (const body of [
    { statusUpdate: 'Unconfirmed', orderValue: 0 },
    { statusUpdate: 'Unconfirmed', orderValue: 80000 },
    { statusUpdate: 'Order Confirmed' },
    { statusUpdate: 'Won', orderValue: 0 },
    { statusUpdate: 'Order Confirmed', orderValue: true },
    { statusUpdate: 'Lost', outcome: 'Order Confirmed', orderValue: 80000 },
  ]) {
    check((await call(ownerToken, logPath, 'POST', body)).status === 400, 'invalid confirmation rejected', body);
  }
  const path = `/api/customers/${second._id}`;
  check((await call(ownerToken, path, 'PUT', { status: 'Lost', data: { status: 'Quotation' } })).status === 400, 'conflicting stage fields rejected');
  check((await call(ownerToken, path, 'PUT', { status: 'Won', data: {} })).status === 400, 'cannot omit confirmed amount on edit');
  await call(ownerToken, logPath, 'POST', { outcome: 'Order confirmed? Not yet' });
  const unchanged = await metrics();
  check(unchanged.actualSales === metricsBefore.actualSales && unchanged.orders === metricsBefore.orders &&
    unchanged.conversionRate === metricsBefore.conversionRate && !(await commissionOf(second)), 'invalid stages and notes cannot change sales, conversion or commission');
  await call(ownerToken, path, 'PUT', { status: 'Lost', data: { location: 'New Place' } });
  const edited = (await call(ownerToken, path)).data.data;
  check(edited.status === 'Lost' && edited.data.status === 'Lost' && edited.auditLog.some(e => e.field === 'status' && e.to === 'Lost'), 'top-level edit updates both stages and audit history');
  await call(ownerToken, path, 'PUT', { data: { status: 'Quotation' } });
  await Customer.collection.updateOne({ customerId: second.customerId }, { $unset: { 'data.status': 1 } });
  const legacy = (await call(ownerToken, path)).data.data;
  check(legacy.data.status === 'Quotation' && legacy.status === 'Quotation', 'legacy top-level stage is returned consistently');
  const viaLog = await call(ownerToken, `/api/followups/${second._id}/log`, 'POST', { outcome: 'Order Confirmed', statusUpdate: 'Order Confirmed', orderValue: 80000, discussionNotes: 'Booked' });
  c = await commissionOf(second);
  check(viaLog.status === 200 && c && c.amount === 1600, 'confirming an order from the follow-up screen earns commission too', viaLog.data);
  const metricsAfter = await metrics();
  check(metricsAfter.orders === metricsBefore.orders && metricsAfter.actualSales === metricsBefore.actualSales &&
    metricsAfter.conversionRate > metricsBefore.conversionRate, 'visit cohort converts without booking sales on the visit date');
  const bookingAfter = await booking();
  const dayAfter = await daily();
  check(c.orderDate === today && dayAfter.salesValue === dayBefore.salesValue + 80000 &&
    dayAfter.ordersCount === dayBefore.ordersCount + 1, 'commission and daily booked sales use the same local day');
  const salesOn = (m) => m.dailyTrend.find((r) => r.date === today).sales;
  check(salesOn(bookingAfter) === salesOn(bookingBefore) + 80000 && bookingAfter.kpi.actualSales === bookingBefore.kpi.actualSales + 80000 &&
    bookingAfter.kpi.orders === bookingBefore.kpi.orders + 1, 'one sale in booking month and trend', { bookingBefore: bookingBefore.kpi, bookingAfter: bookingAfter.kpi });
  const annual = await get('/api/dashboard/yearly?year=' + today.slice(0, 4));
  check(annual.months.find((m) => m.month === bookingMonth).sales === bookingAfter.kpi.actualSales &&
    (await get('/api/dashboard/target-progress?month=' + bookingMonth)).actualSales === bookingAfter.kpi.actualSales,
    'annual and target progress reconcile to booking month');
  const lost = await call(ownerToken, '/api/lost-sales', 'POST', { customerId: second.customerId, customerName: 'Follow-up Route', phone: '9111100003', quoteValue: 80000, salesperson: 'Counter Staff', lostReason: 'Price too high', competitor: 'Local Dealer' });
  c = await commissionOf(second);
  check(lost.status === 201 && c.status === 'cancelled', 'recording the order as lost cancels the commission', { lost: lost.status, c: c && c.status });
  const lostRow = await LostSale.findOne({ customerId: second.customerId });
  const movePath = `/api/lost-sales/${lostRow._id}`;
  check((await call(ownerToken, movePath, 'PUT', { pipelineStatus: 'Order Confirmed' })).status === 400, 'lost sale requires explicit order amount');
  const reopened = await call(ownerToken, movePath, 'PUT', { pipelineStatus: 'Follow-up' });
  const history = (await call(ownerToken, path)).data.data;
  check(reopened.status === 200 && history.status === 'Follow-up' && history.data.status === 'Follow-up' &&
    history.auditLog.some(e => e.from === 'Lost' && e.to === 'Follow-up'), 'lost sale reopens with matching stages and history');
  const queue = async (tab) => (await call(ownerToken, '/api/followups?tab=' + tab + '&salesperson=Counter%20Staff')).data;
  for (const [offset, tab] of [[-1, 'overdue'], [0, 'today'], [1, 'upcoming'], [7, 'upcoming'], [8, 'future'], [null, 'unscheduled']]) {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    const nextFollowUp = offset === null ? '' : toDateString(date);
    const update = await call(ownerToken, path, 'PUT', { data: { nextFollowUp, quotationValue: 150000 } });
    const all = await queue('all');
    const subset = await queue(tab);
    const found = subset.data.find((f) => f.customerId === second.customerId);
    check(update.status === 200 && found?.bucket === tab && subset.data.length === all.counts[tab] &&
      all.data.length === ['overdue','today','upcoming','future','unscheduled'].reduce((n, key) => n + all.counts[key], 0),
      'follow-up bucket ' + offset + ' → ' + tab, subset.counts);
    check(all.counts.hotPipelineValue === all.data.filter((f) => f.leadTemperature === 'Hot')
      .reduce((n, f) => n + f.quotationValue, 0), 'scoped hot value excludes other temperatures');
  }
  await Customer.deleteOne({ _id: second._id });
  await LostSale.deleteMany({ customerId: second.customerId });

  const third = (await call(ownerToken, '/api/customers', 'POST', lead('Delete Route', '9111100004', 'Counter Staff', { referrer: A, status: 'Order Confirmed', orderValue: 60000 }))).data.data;
  c = await commissionOf(third);
  check(c && c.amount === 1200, 'a lead saved as an order from the start earns commission');
  const del = await call(ownerToken, `/api/customers/${third._id}`, 'DELETE');
  c = await commissionOf(third);
  check(del.status === 200 && c.status === 'cancelled' && /deleted/.test(c.cancelReason), 'deleting the customer cancels the commission but keeps its history');

  const noRef = (await call(ownerToken, '/api/customers', 'POST', lead('No Referrer', '9111100005', 'Counter Staff', { status: 'Order Confirmed', orderValue: 90000 }))).data.data;
  check((await commissionOf(noRef)) === null, 'an order without a referrer earns no commission');
  const cleared = await call(ownerToken, `/api/customers/${cust._id}`, 'PUT', { data: { referrer: '' } });
  c = await commissionOf(cust);
  check(cleared.status === 200 && c.status === 'cancelled', 'removing the referrer cancels the commission');
  await call(ownerToken, `/api/customers/${cust._id}`, 'PUT', { data: { referrer: A } });

  console.log('\n[Commission] Confirmed people only, rates, start date...');
  const rq = await Commission.findOne({ referrerCode: R });
  check(rq === null, 'no commission exists for the unconfirmed referrer yet');
  const mason = (await call(ownerToken, '/api/customers', 'POST', lead('Mason Job', '9111100006', 'Counter Staff', { referrer: R, status: 'Order Confirmed', orderValue: 70000 }))).data.data;
  const mc = await commissionOf(mason);
  check(mc && mc.amount === 500 && mc.rule.mode === 'flat', 'a mason earns the flat rate for masons');
  const blocked = await call(ownerToken, '/api/referrers/commissions/approve', 'POST', { referrerCode: R });
  check(blocked.status === 200 && blocked.data.approved === 0 && /not been confirmed/.test(blocked.data.skipped[0]?.reason || ''), 'commission for an unconfirmed referrer cannot be approved', blocked.data);
  const payBlocked = await call(ownerToken, `/api/referrers/${R}/payouts`, 'POST', { amount: 100 });
  check(payBlocked.status === 400, 'and nothing can be paid to them yet');
  await call(ownerToken, `/api/referrers/${R}`, 'PUT', { verified: true });
  const okNow = await call(ownerToken, '/api/referrers/commissions/approve', 'POST', { referrerCode: R });
  check(okNow.data.approved === 1, 'once the owner confirms them, it can be approved');

  const own = await call(ownerToken, `/api/referrers/${A}`, 'PUT', { rule: { mode: 'flat', rate: 750 } });
  c = await commissionOf(cust);
  check(own.status === 200 && own.data.recalculated >= 1 && c.amount === 750 && c.rule.source === 'referrer', 'a rate set for one referrer updates their pending commission straight away', own.data);
  await call(ownerToken, `/api/referrers/${A}`, 'PUT', { rule: { mode: 'default' } });
  await call(ownerToken, '/api/referrers/settings', 'PUT', { defaults: { Architect: { mode: 'percent', rate: 3 } } });
  c = await commissionOf(cust);
  check(c.amount === 3000, 'new default rates update commission that is still pending', c.amount);
  await call(ownerToken, '/api/referrers/settings', 'PUT', { startDate: '2026-09-01' });
  const early = (await call(ownerToken, '/api/customers', 'POST', lead('Before Start Date', '9111100007', 'Counter Staff', { referrer: A, status: 'Order Confirmed', orderValue: 50000 }))).data.data;
  check((await commissionOf(early)) === null, 'leads entered before the start date earn nothing');
  await call(ownerToken, '/api/referrers/settings', 'PUT', { startDate: '' });
  await call(ownerToken, '/api/referrers/settings', 'PUT', { enabled: false });
  const off = await call(ownerToken, '/api/customer-form');
  check(!off.data.data.fields.some((f) => f.name === 'referrer'), 'switching the feature off hides the form field');
  await call(ownerToken, '/api/referrers/settings', 'PUT', { enabled: true });

  console.log('\n[Commission] Lists, summary and old leads...');
  const unassigned = await call(ownerToken, '/api/referrers/unassigned-leads');
  check(unassigned.status === 200 && unassigned.data.data.some((l) => l.name === 'No Referrer') && !unassigned.data.data.some((l) => l.name === 'Mason Job'), 'the worklist shows referral leads that still have no referrer');
  const summary = (await call(ownerToken, '/api/referrers/summary')).data.data;
  check(summary.referrers >= 7 && typeof summary.owed === 'number' && Array.isArray(summary.top) && summary.top.length > 0, 'the summary for the dashboard is available', summary);
  const searched = await call(ownerToken, '/api/referrers?search=Anand');
  check(searched.data.data.length === 1 && searched.data.data[0].code === A, 'search finds a referrer by name');
  const weird = await call(ownerToken, '/api/referrers?search=%2B91(');
  check(weird.status === 200, 'search text with symbols does not break');
  const commissionsList = await call(ownerToken, `/api/referrers/commissions?referrer=${A}&status=cancelled`);
  check(commissionsList.status === 200 && commissionsList.data.data.every((x) => x.status === 'cancelled' && x.referrerCode === A), 'the commission list can be filtered');

  console.log('\n[Commission] Backup and restore...');
  const exported = await call(ownerToken, '/api/backup/export');
  const before = await detail(A);
  check(exported.data.data.data.referrers.length >= 7 && exported.data.data.data.commissions.length >= 4 && exported.data.data.data.payouts.length === 2 && exported.data.data.data.commissionSettings, 'the backup holds referrers, commission, payments and rates');
  check(!JSON.stringify(exported.data.data.data.referrers).includes('password'), 'and nothing secret');
  await Promise.all([Referrer.deleteMany({}), Commission.deleteMany({}), Payout.deleteMany({}), SystemSetting.deleteOne({ key: 'commissionSettings' })]);
  const restored = await call(ownerToken, '/api/backup/restore', 'POST', { backupData: exported.data.data });
  check(restored.status === 200 && restored.data.counts.referrers >= 7 && restored.data.counts.commissions >= 4 && restored.data.counts.payouts === 2, 'restoring brings everything back', restored.data);
  const after = await detail(A);
  check(after.referrer.owed === before.referrer.owed && after.referrer.paid === before.referrer.paid && after.referrer.leads === before.referrer.leads && after.payouts.length === before.payouts.length, 'with the same balance, payments and leads', { before: before.referrer, after: after.referrer });
  const next = await call(ownerToken, '/api/referrers', 'POST', { name: 'After Restore', phone: '9333300001', type: 'Builder' });
  check(next.status === 201 && !codes.includes(next.data.data.code) && next.data.data.code !== A, 'new referrer codes carry on after a restore without repeating', next.data.data.code);

  console.log(`\n[Commission] ${passed} referral and commission checks passed`);
  return { passed };
};
