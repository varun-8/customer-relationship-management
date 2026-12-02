const mongoose = require('mongoose');

/** Money handed to a referrer. Never deleted: a mistake is voided, so the books always show what happened. */
const payoutSchema = new mongoose.Schema(
  {
    referrerCode: { type: String, required: true, index: true },
    referrerName: { type: String, default: '' },
    date: { type: String, required: true }, // YYYY-MM-DD
    amount: { type: Number, required: true, min: [0.01, 'Amount must be more than zero'] },
    mode: { type: String, enum: ['cash', 'upi', 'bank', 'cheque', 'other'], default: 'cash' },
    reference: { type: String, default: '', trim: true, maxlength: 80 },
    note: { type: String, default: '', trim: true, maxlength: 300 },
    voided: { type: Boolean, default: false, index: true },
    voidReason: { type: String, default: '' },
    voidedAt: { type: Date },
    voidedBy: { type: String },
    createdBy: {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      name: { type: String, default: 'System' },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Payout', payoutSchema);
