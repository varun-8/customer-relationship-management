const mongoose = require('mongoose');

/**
 * What one referred order earns its referrer. One row per customer record.
 *   pending   = order confirmed, waiting for the owner to approve it for payment
 *   approved  = counts towards what the showroom owes the referrer
 *   cancelled = the order was lost, reopened, removed, or no longer has this referrer
 * What has been paid is not stored here: it is the sum of the referrer's payouts (see Payout).
 */
const historySchema = new mongoose.Schema(
  {
    at: { type: Date, default: Date.now },
    by: { type: String, default: 'System' },
    action: { type: String, required: true },
    note: { type: String, default: '' },
    amount: { type: Number },
  },
  { _id: false }
);

const commissionSchema = new mongoose.Schema(
  {
    customerRef: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true, unique: true },
    customerId: { type: String, required: true, index: true },
    customerName: { type: String, default: '' },
    referrerCode: { type: String, required: true, index: true },
    referrerName: { type: String, default: '' },
    orderDate: { type: String, default: '' }, // YYYY-MM-DD the order was recorded
    orderValue: { type: Number, default: 0, min: 0 },
    // the rate used, kept so the amount can always be explained
    rule: {
      mode: { type: String, default: 'percent' },
      rate: { type: Number, default: 0 },
      slabs: { type: Array, default: undefined },
      cap: { type: Number, default: null },
      source: { type: String, default: 'fallback' }, // referrer | type | fallback | manual
    },
    amount: { type: Number, default: 0, min: 0 },
    manualAmount: { type: Number, default: null, min: 0 }, // owner override; wins over the rate
    status: { type: String, enum: ['pending', 'approved', 'cancelled'], default: 'pending', index: true },
    needsReview: { type: Boolean, default: false }, // value or referrer changed after approval
    approvedAt: { type: Date },
    approvedBy: { type: String },
    cancelReason: { type: String, default: '' },
    history: { type: [historySchema], default: [] },
  },
  { timestamps: true }
);

commissionSchema.index({ referrerCode: 1, status: 1 });

module.exports = mongoose.model('Commission', commissionSchema);
