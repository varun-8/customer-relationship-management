const mongoose = require('mongoose');

/** One sellable product with its size, unit and price. */
const catalogItemSchema = new mongoose.Schema(
  {
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'CatalogCategory', required: true, index: true },
    name: { type: String, required: [true, 'Item name is required'], trim: true, maxlength: 120 },
    sku: { type: String, trim: true, maxlength: 40, default: '' },
    size: { type: String, trim: true, maxlength: 40, default: '' }, // e.g. 600x600 mm, 1 L, 20 kg
    unit: { type: String, trim: true, maxlength: 20, default: '' }, // empty = use the category unit
    price: { type: Number, required: [true, 'Price is required'], min: 0 },
    taxPct: { type: Number, default: null, min: 0, max: 100 }, // null = use the default tax in settings
    coveragePerUnit: { type: Number, default: 0, min: 0 }, // area one unit covers (sq.ft per box); 0 = not applicable
    active: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

catalogItemSchema.index({ category: 1, name: 1 });

module.exports = mongoose.model('CatalogItem', catalogItemSchema);
