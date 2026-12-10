const Customer = require('../models/Customer');
const LostSale = require('../models/LostSale');

const round = (n) => Math.round((Number(n) || 0) * 100) / 100;

/**
 * Counter-offer options from the logged rival price gap.
 * The gap is how much the rival undercut our quote by.
 */
const suggestCounterOffers = (quoteValue, priceDifference) => {
  const quote = Math.max(Number(quoteValue) || 0, 0);
  const gap = Math.min(Math.max(Number(priceDifference) || 0, 0), quote);
  const pct = (amt) => (quote > 0 ? round((amt / quote) * 100) : 0);
  const roundTo = (n) => Math.round(n / 100) * 100;
  const out = [];
  if (gap > 0) {
    out.push({ strategy: 'match', label: 'Match rival price', counterValue: quote - gap, discountAmount: gap, discountPct: pct(gap) });
    const half = roundTo(gap / 2);
    if (half > 0 && half < gap) {
      out.push({ strategy: 'halfway', label: 'Meet halfway', counterValue: quote - half, discountAmount: half, discountPct: pct(half) });
    }
  }
  out.push({ strategy: 'hold', label: 'Hold price, add value', counterValue: quote, discountAmount: 0, discountPct: 0 });
  return out;
};

/**
 * Outcome of each reopened (win-back) deal, read from the linked customer's current stage:
 *  won    -> customer reached "Order Confirmed"
 *  relost -> customer is Lost again
 *  open   -> still being worked
 */
const buildWinBackSummary = async ({ from, to, salesperson } = {}) => {
  const query = { status: 'win_back' };
  if (from || to) {
    query.winBackDate = {};
    if (from) query.winBackDate.$gte = from;
    if (to) query.winBackDate.$lt = to;
  }
  if (salesperson) query.salesperson = salesperson;

  const records = await LostSale.find(query).lean();
  const refs = records.map((r) => r.customerRef).filter(Boolean);
  const customers = refs.length ? await Customer.find({ _id: { $in: refs } }).select('status data').lean() : [];
  const byId = new Map(customers.map((c) => [String(c._id), c]));

  let won = 0;
  let relost = 0;
  let open = 0;
  let recoveredValue = 0;
  let offeredDiscount = 0;
  let openValue = 0;
  const items = [];

  for (const r of records) {
    const c = r.customerRef ? byId.get(String(r.customerRef)) : null;
    const d = c ? (c.data instanceof Map ? Object.fromEntries(c.data) : (c.data || {})) : {};
    const stage = c ? (d.status || c.status || '') : '';
    let outcome = 'open';
    if (stage === 'Order Confirmed') outcome = 'won';
    else if (/lost/i.test(stage)) outcome = 'relost';
    const value = Number(d.orderValue) || Number(d.quotationValue) || Number(r.winBackOffer?.counterValue) || Number(r.quoteValue) || 0;

    if (outcome === 'won') { won += 1; recoveredValue += value; offeredDiscount += Number(r.winBackOffer?.discountAmount) || 0; }
    else if (outcome === 'relost') relost += 1;
    else { open += 1; openValue += value; }

    items.push({
      _id: r._id,
      customerName: r.customerName,
      salesperson: r.salesperson,
      outcome,
      value,
      originalQuote: r.quoteValue,
      winBackDate: r.winBackDate,
    });
  }

  const reopened = records.length;
  const decided = won + relost;
  return {
    reopened,
    won,
    relost,
    open,
    recoveredValue,
    openValue,
    offeredDiscount,
    // share of reopened deals that closed as orders
    winBackRate: reopened > 0 ? round((won / reopened) * 100) : 0,
    // share of decided deals that closed (ignores deals still in play)
    closeRate: decided > 0 ? round((won / decided) * 100) : 0,
    items: items.sort((a, b) => new Date(b.winBackDate || 0) - new Date(a.winBackDate || 0)).slice(0, 5),
  };
};

const monthRange = (month) => {
  const [y, m] = String(month).split('-').map(Number);
  return { from: new Date(y, m - 1, 1), to: new Date(y, m, 1) };
};
const yearRange = (year) => ({ from: new Date(Number(year), 0, 1), to: new Date(Number(year) + 1, 0, 1) });

module.exports = { suggestCounterOffers, buildWinBackSummary, monthRange, yearRange };
