/**
 * Keeps a customer's commission right after the customer is saved. Called wherever an order can be created,
 * changed, lost or removed. It never throws: a problem here must not stop a salesperson saving a lead.
 */
const Commission = require('../models/Commission');
const Referrer = require('../models/Referrer');
const { getSettings, resolveRule, computeAmount } = require('./commission');
const { toDateString } = require('./date');

const plain = (data) => (data instanceof Map ? Object.fromEntries(data) : typeof data?.toObject === 'function' ? data.toObject() : data || {});
const who = (user) => user?.name || 'System';
const push = (doc, action, user, note = '', amount) => doc.history.push({ at: new Date(), by: who(user), action, note, ...(amount !== undefined ? { amount } : {}) });

const cancel = async (existing, reason, user) => {
  if (!existing || existing.status === 'cancelled') return existing;
  existing.status = 'cancelled';
  existing.cancelReason = reason;
  existing.needsReview = false;
  push(existing, 'cancelled', user, reason);
  await existing.save();
  return existing;
};

/**
 * @param customer a saved Customer document
 * @param data     the customer's data after the change (plain object, Map or document)
 * @param user     who made the change (for the history)
 */
const syncCustomerCommission = async (customer, data, user) => {
  try {
    const settings = await getSettings();
    if (!settings.enabled) return null;

    const d = plain(data ?? customer.data);
    const orderDate = plain(customer.data).orderDate || d.orderDate || d.entryDate || toDateString(new Date());
    const confirmed = (d.status || customer.status) === 'Order Confirmed';
    const code = String(d.referrer || '').trim();
    const existing = await Commission.findOne({ customerRef: customer._id });

    if (!confirmed) return cancel(existing, 'The order is no longer confirmed', user);
    if (!code) return cancel(existing, 'No referrer on this order any more', user);

    const referrer = await Referrer.findOne({ code });
    if (!referrer) return cancel(existing, 'The referrer was not found', user);

    // leads entered before the start date never earn commission
    const entryDate = String(d.entryDate || '').slice(0, 10);
    if (!existing && settings.startDate && entryDate && entryDate < settings.startDate) return null;

    // Do not calculate a fixed payout or rewrite historical commissions from an estimate.
    if (!require('./status').validOrderAmount(d.orderValue)) return existing;
    const orderValue = Number(d.orderValue);
    const { rule, source } = resolveRule(referrer, settings);
    const worked = () => computeAmount(orderValue, rule, { minOrderValue: settings.minOrderValue });

    if (!existing) {
      const doc = new Commission({
        customerRef: customer._id,
        customerId: customer.customerId,
        customerName: String(d.customerName || ''),
        referrerCode: referrer.code,
        referrerName: referrer.name,
        orderDate,
        orderValue,
        rule: { ...rule, source },
        amount: worked(),
      });
      push(doc, 'created', user, `Order of ₹${orderValue.toLocaleString('en-IN')} confirmed`, doc.amount);
      try {
        await doc.save();
      } catch (error) {
        if (error?.code !== 11000) throw error; // two saves at the same moment: the other one created it
      }
      return doc;
    }

    const revived = existing.status === 'cancelled';
    const valueChanged = existing.orderValue !== orderValue;
    const referrerChanged = existing.referrerCode !== referrer.code;
    if (!revived && !valueChanged && !referrerChanged) {
      existing.customerName = String(d.customerName || existing.customerName);
      if (existing.isModified()) await existing.save();
      return existing;
    }

    const before = existing.amount;
    existing.customerName = String(d.customerName || existing.customerName);
    existing.referrerCode = referrer.code;
    existing.referrerName = referrer.name;
    existing.orderValue = orderValue;
    existing.rule = { ...rule, source: existing.manualAmount !== null && existing.manualAmount !== undefined ? 'manual' : source };
    existing.amount = existing.manualAmount !== null && existing.manualAmount !== undefined ? existing.manualAmount : worked();

    if (revived) {
      existing.orderDate = orderDate;
      existing.status = 'pending';
      existing.cancelReason = '';
      existing.approvedAt = undefined;
      existing.approvedBy = undefined;
      push(existing, 'reopened', user, 'The order was confirmed again', existing.amount);
    } else if (referrerChanged) {
      // a different person now gets this commission: the owner must approve it again
      if (existing.status === 'approved') existing.needsReview = true;
      existing.status = 'pending';
      existing.approvedAt = undefined;
      existing.approvedBy = undefined;
      push(existing, 'referrer changed', user, `Now ${referrer.name} (${referrer.code})`, existing.amount);
    } else {
      if (existing.status === 'approved') existing.needsReview = true;
      push(existing, 'value changed', user, `Order value ₹${existing.orderValue.toLocaleString('en-IN')}, commission ₹${before} to ₹${existing.amount}`, existing.amount);
    }
    await existing.save();
    return existing;
  } catch (error) {
    console.warn('Error in syncCustomerCommission:', error.message);
    return null;
  }
};

/** The customer record was deleted: its commission is cancelled (the history stays). */
const cancelCustomerCommission = async (customer, user) => {
  try {
    const existing = await Commission.findOne({ customerRef: customer._id });
    return await cancel(existing, 'The customer record was deleted', user);
  } catch (error) {
    console.warn('Error in cancelCustomerCommission:', error.message);
    return null;
  }
};

module.exports = { syncCustomerCommission, cancelCustomerCommission };
