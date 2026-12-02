const mongoose = require('mongoose');

/**
 * Someone outside the showroom who sends customers: an architect, engineer, mason, contractor…
 * A lead is linked to a referrer by `code` (stored in the customer's `referrer` field).
 */
const ruleSchema = new mongoose.Schema(
  {
    // 'default' = use the rate set for this referrer's type in Commission settings
    mode: { type: String, enum: ['default', 'percent', 'flat', 'slab'], default: 'default' },
    rate: { type: Number, default: 0, min: 0 },
    slabs: [{ _id: false, from: { type: Number, min: 0 }, mode: { type: String, enum: ['percent', 'flat'] }, rate: { type: Number, min: 0 } }],
    cap: { type: Number, default: null, min: 0 },
  },
  { _id: false }
);

const referrerSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: [true, 'Name is required'], trim: true, maxlength: 80 },
    // last 10 digits of the mobile number: one person can only be listed once
    phoneKey: { type: String, required: true, unique: true },
    phone: { type: String, required: true, trim: true },
    type: { type: String, default: 'Architect', trim: true, maxlength: 40 },
    firm: { type: String, default: '', trim: true, maxlength: 80 },
    area: { type: String, default: '', trim: true, maxlength: 80 },
    upiId: { type: String, default: '', trim: true, maxlength: 80 },
    notes: { type: String, default: '', trim: true, maxlength: 500 },
    active: { type: Boolean, default: true },
    // added by a salesperson on the phone: no commission can be paid until the owner confirms the person is genuine
    verified: { type: Boolean, default: true },
    rule: { type: ruleSchema, default: () => ({ mode: 'default' }) },
    createdBy: {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      name: { type: String, default: 'System' },
      role: { type: String, default: 'employee' },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Referrer', referrerSchema);
