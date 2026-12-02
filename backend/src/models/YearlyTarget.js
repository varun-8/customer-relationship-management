const mongoose = require('mongoose');

/**
 * Annual showroom revenue target. Kept apart from SalesTarget (which is one document per month)
 * so yearly figures never get mixed into monthly sums.
 */
const yearlyTargetSchema = new mongoose.Schema(
  {
    year: {
      type: String, // 'YYYY'
      required: true,
      unique: true,
      index: true,
    },
    target: {
      type: Number,
      required: true,
      min: [0, 'Target cannot be negative'],
    },
    updatedBy: {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      name: { type: String, default: 'Admin' },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('YearlyTarget', yearlyTargetSchema);
