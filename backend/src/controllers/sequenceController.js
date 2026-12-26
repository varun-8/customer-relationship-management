const Sequence = require('../models/Sequence');
const { previewNextId } = require('../utils/idGenerator');
const { sendServerError } = require('../utils/httpError');

// @desc Get current sequence config for customer ID
// @route GET /api/sequence/customer-id
const getSequenceConfig = async (req, res) => {
  try {
    let sequence = await Sequence.findOne({ key: 'customer_id' });
    if (!sequence) {
      sequence = await Sequence.create({
        key: 'customer_id',
        prefix: 'VAS-',
        currentValue: 0,
        startValue: 1,
        padding: 6,
        step: 1,
      });
    }

    const preview = await previewNextId('customer_id');

    res.json({
      success: true,
      data: {
        key: sequence.key,
        prefix: sequence.prefix,
        currentValue: sequence.currentValue,
        startValue: sequence.startValue,
        padding: sequence.padding,
        step: sequence.step,
        nextPreview: preview,
      },
    });
  } catch (error) {
    return sendServerError(res, error, 'getSequenceConfig', 'Failed to load sequence settings.');
  }
};

// @desc Update sequence configuration (Owner/Admin only)
// @route PUT /api/sequence/customer-id
const updateSequenceConfig = async (req, res) => {
  try {
    const { prefix, startValue, padding, step, currentValue } = req.body;

    let sequence = await Sequence.findOne({ key: 'customer_id' });
    if (!sequence) {
      sequence = new Sequence({ key: 'customer_id' });
    }

    const whole = (v, min, max) => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isInteger(Number(v)) && Number(v) >= min && Number(v) <= max;
    const refuse = (message) => res.status(400).json({ success: false, message });
    if (prefix !== undefined && (typeof prefix !== 'string' || !/^[A-Za-z0-9_-]{0,12}$/.test(prefix.trim()))) {
      return refuse('The ID prefix can have up to 12 letters, numbers, dashes or underscores (for example CUS-).');
    }
    if (startValue !== undefined && !whole(startValue, 0, 1e9)) return refuse('The starting number must be a whole number from 0 to 1,000,000,000.');
    if (padding !== undefined && !whole(padding, 1, 12)) return refuse('The number of digits must be a whole number from 1 to 12.');
    if (step !== undefined && !whole(step, 1, 1000)) return refuse('The step must be a whole number from 1 to 1,000.');
    if (currentValue !== undefined && !whole(currentValue, 0, 1e12)) return refuse('The current number must be a whole number of zero or more.');

    if (prefix !== undefined) sequence.prefix = prefix.trim().toUpperCase();
    if (startValue !== undefined) sequence.startValue = Number(startValue);
    if (padding !== undefined) sequence.padding = Number(padding);
    if (step !== undefined) sequence.step = Number(step);
    if (currentValue !== undefined) sequence.currentValue = Number(currentValue);

    sequence.updatedAt = new Date();
    await sequence.save();

    const preview = await previewNextId('customer_id');

    res.json({
      success: true,
      message: 'Customer ID sequence settings updated successfully',
      data: {
        key: sequence.key,
        prefix: sequence.prefix,
        currentValue: sequence.currentValue,
        startValue: sequence.startValue,
        padding: sequence.padding,
        step: sequence.step,
        nextPreview: preview,
      },
    });
  } catch (error) {
    return sendServerError(res, error, 'updateSequenceConfig', 'Failed to update sequence.');
  }
};

module.exports = {
  getSequenceConfig,
  updateSequenceConfig,
};
