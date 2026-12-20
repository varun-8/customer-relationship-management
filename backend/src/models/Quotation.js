const mongoose = require('mongoose');

const lineSchema = new mongoose.Schema(
  {
    item: { type: mongoose.Schema.Types.ObjectId, ref: 'CatalogItem' },
    room: { type: String, trim: true, default: '' }, // optional room/area label (e.g. Living Floor, Master Bath)
    category: { type: String, trim: true, default: '' }, // category name kept on the quote so old quotes never change
    name: { type: String, required: true, trim: true },
    size: { type: String, trim: true, default: '' },
    unit: { type: String, trim: true, default: 'nos' },
    area: { type: Number, default: 0 }, // area asked for (when worked out from an area)
    wastagePct: { type: Number, default: 0 },
    coveragePerUnit: { type: Number, default: 0 },
    qty: { type: Number, required: true },
    rate: { type: Number, required: true },
    discountPct: { type: Number, default: 0 },
    taxPct: { type: Number, default: 0 },
    amount: { type: Number, default: 0 }, // after line discount, before tax
  },
  { _id: false }
);

const quotationSchema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true, index: true },
    customerRef: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', index: true },
    customerId: { type: String, trim: true, index: true },
    customerName: { type: String, required: true, trim: true },
    phone: { type: String, trim: true },
    siteLocation: { type: String, trim: true, default: '' },
    salesperson: { type: String, trim: true, default: '' },
    lines: { type: [lineSchema], default: [] },

    additionalCharges: {
      type: [
        {
          _id: false,
          label: { type: String, trim: true, default: '' },
          amount: { type: Number, default: 0 },
        },
      ],
      default: [],
    },
    chargesTotal: { type: Number, default: 0 },

    discountType: { type: String, enum: ['percent', 'amount'], default: 'percent' },
    discountValue: { type: Number, default: 0 },

    subtotal: { type: Number, default: 0 }, // before any discount
    lineDiscountTotal: { type: Number, default: 0 },
    overallDiscount: { type: Number, default: 0 },
    discountTotal: { type: Number, default: 0 },
    discountPct: { type: Number, default: 0 }, // effective share of the subtotal
    taxTotal: { type: Number, default: 0 },
    total: { type: Number, default: 0 },

    // Revision thread tracking (QT-00012 -> QT-00012-R1 -> -R2)
    baseNumber: { type: String, trim: true, default: '', index: true },
    revision: { type: Number, default: 0 },
    parentQuotationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Quotation' },
    previousTotal: { type: Number, default: null },
    supersededBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Quotation' },
    supersededByNumber: { type: String, trim: true, default: '' },

    orderConfirmation: {
      confirmedAt: { type: Date },
      confirmedBy: { type: String, trim: true, default: '' },
      advancePaid: { type: Number, default: 0 },
      balanceDue: { type: Number, default: 0 },
      paymentMode: { type: String, trim: true, default: '' },
      notes: { type: String, trim: true, default: '' },
    },

    status: { type: String, enum: ['draft', 'sent', 'accepted', 'declined'], default: 'draft', index: true },
    approval: {
      status: { type: String, enum: ['not_required', 'pending', 'approved', 'rejected'], default: 'not_required', index: true },
      requestedBy: { type: String, default: '' },
      decidedBy: { type: String, default: '' },
      decidedAt: { type: Date },
      note: { type: String, default: '' },
    },
    validUntil: { type: String, default: '' }, // YYYY-MM-DD
    notes: { type: String, trim: true, default: '' },
    terms: { type: String, trim: true, default: '' },
    documentTitle: { type: String, trim: true, default: '' },
    sentAt: { type: Date },

    signature: {
      customerImage: { type: String, default: '' },
      signerName: { type: String, trim: true, default: '' },
      signerPhone: { type: String, trim: true, default: '' },
      signedAt: { type: Date },
      signedVia: { type: String, enum: ['', 'desktop', 'mobile', 'public_link'], default: '' },
    },

    createdBy: {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      name: { type: String, default: 'Staff' },
      role: { type: String, default: 'employee' },
    },
  },
  { timestamps: true }
);

quotationSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Quotation', quotationSchema);
