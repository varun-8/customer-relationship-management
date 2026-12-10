const mongoose = require('mongoose');

/**
 * A product group the business sells (Tiles, Sanitary Ware, Paint, Furniture...).
 * Owners create and change these in Settings, so the CRM is not tied to one trade.
 */
const catalogCategorySchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Category name is required'], trim: true, maxlength: 60 },
    nameKey: { type: String, required: true, unique: true, index: true }, // lower-case name, prevents duplicates
    unit: { type: String, trim: true, default: 'nos', maxlength: 20 }, // default selling unit
    areaBased: { type: Boolean, default: false }, // quantities are worked out from an area (floor, wall, paint)
    defaultWastagePct: { type: Number, default: 0, min: 0, max: 100 },
    color: { type: String, default: '#2563EB' },
    sortOrder: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('CatalogCategory', catalogCategorySchema);
