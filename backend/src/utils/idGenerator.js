const Sequence = require('../models/Sequence');
const Customer = require('../models/Customer');

const DEFAULTS = { prefix: 'CUS-', currentValue: 0, startValue: 1, padding: 6, step: 1 };

/** Highest number already used by a customer ID (works for any prefix). Computed inside the database. */
const highestExistingNumber = async () => {
  const [row] = await Customer.aggregate([
    { $project: { match: { $regexFind: { input: '$customerId', regex: '\\d+' } } } },
    { $group: { _id: null, max: { $max: { $convert: { input: '$match.match', to: 'long', onError: 0, onNull: 0 } } } } },
  ]);
  return Number(row?.max || 0);
};

const ensureSequence = async (key) => {
  try {
    return await Sequence.findOneAndUpdate({ key }, { $setOnInsert: { key, ...DEFAULTS } }, { upsert: true, new: true });
  } catch (error) {
    if (error.code === 11000) return Sequence.findOne({ key }); // another request created it first
    throw error;
  }
};

/** Moves the counter past every ID already in use (after a restore, an import or a manual change). */
const syncSequence = async (key = 'customer_id') => {
  const max = await highestExistingNumber();
  await Sequence.updateOne({ key }, { $max: { currentValue: max } });
};

/**
 * Hands out the next ID. The increment happens in one database operation, so two people saving at the same
 * moment can never receive the same number.
 */
const generateNextId = async (key = 'customer_id') => {
  const sequence = await ensureSequence(key);
  const step = sequence.step || 1;
  await Sequence.updateOne({ key }, { $max: { currentValue: (sequence.startValue || 1) - step } });
  const updated = await Sequence.findOneAndUpdate(
    { key },
    { $inc: { currentValue: step }, $set: { updatedAt: new Date() } },
    { new: true }
  );

  const number = updated.currentValue;
  return {
    id: `${updated.prefix ?? DEFAULTS.prefix}${String(number).padStart(updated.padding || DEFAULTS.padding, '0')}`,
    number,
    prefix: updated.prefix,
    padding: updated.padding,
  };
};

const isDuplicateCustomerId = (error) => error?.code === 11000 && /customerId/.test(JSON.stringify(error.keyPattern || error.message));

/**
 * Runs `create(customerId)` with a fresh ID. If the counter had fallen behind and the ID is taken,
 * the counter is moved forward and the save is retried.
 */
const createWithUniqueId = async (create, key = 'customer_id') => {
  for (let attempt = 1; ; attempt += 1) {
    const { id } = await generateNextId(key);
    try {
      return await create(id);
    } catch (error) {
      if (!isDuplicateCustomerId(error) || attempt >= 8) throw error;
      await syncSequence(key);
    }
  }
};

/** Preview of the next ID without using it up. */
const previewNextId = async (key = 'customer_id') => {
  const sequence = await Sequence.findOne({ key });
  const prefix = sequence?.prefix ?? DEFAULTS.prefix;
  const padding = sequence?.padding ?? DEFAULTS.padding;
  const highest = Math.max(sequence?.currentValue ?? 0, await highestExistingNumber());
  const next = Math.max(highest + (sequence?.step || 1), sequence?.startValue || 1);
  return `${prefix}${String(next).padStart(padding, '0')}`;
};

module.exports = {
  generateNextId,
  createWithUniqueId,
  syncSequence,
  previewNextId,
};
