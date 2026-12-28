const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema({
  customerId: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    index: true,
  },
  formVersion: {
    type: Number,
    required: true,
    default: 1,
  },
  data: {
    type: Map,
    of: mongoose.Schema.Types.Mixed,
    default: {},
  },
  status: {
    type: String,
    default: 'active',
  },
  notes: {
    type: String,
    default: '',
  },
  createdBy: {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    name: { type: String, default: 'System' },
    role: { type: String, default: 'employee' },
  },
  updatedBy: {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    name: { type: String },
    role: { type: String },
  },
  auditLog: {
    type: [
      {
        _id: false,
        at: { type: Date, default: Date.now },
        by: { type: String, default: 'System' },
        field: { type: String, default: '' },
        from: { type: String, default: '' },
        to: { type: String, default: '' },
      },
    ],
    default: [],
  },
  createdAt: {
    type: Date,
    default: Date.now,
    index: true,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

const { canonicalStage } = require('../utils/status');

// Normalize API/report snapshots without rewriting stored backups or running a migration.
customerSchema.post(['find', 'findOne'], function normalizeSnapshot(result) {
  const { lean } = this.mongooseOptions();
  if (!lean || lean.rawBackup) return;
  for (const row of Array.isArray(result) ? result : [result]) {
    if (!row?.data || !Object.hasOwn(row, 'status') || row.status === 'archived') continue;
    row.status = row.data.status = canonicalStage(row.data.status, row.status);
  }
});

customerSchema.post('init', function rememberStage(doc) {
  doc.$locals.savedStage = canonicalStage(doc.data?.get('status'), doc.status);
});

customerSchema.post('save', function rememberSavedStage(doc) {
  doc.$locals.savedStage = doc.status;
});

customerSchema.pre('save', function alignStage() {
  if (!this.data || this.status === 'archived') return;
  const stage = canonicalStage(this.data.get('status'), this.status);
  const previous = this.$locals.savedStage;
  if (previous && previous !== stage) {
    this.auditLog.push({ by: this.$locals.actor || 'System', field: 'status', from: previous, to: stage });
    this.auditLog = this.auditLog.slice(-50);
  }
  this.status = stage;
  this.data.set('status', stage);
});

// High-performance query indexes
customerSchema.index({ customerId: 'text' });
customerSchema.index({ createdAt: -1, _id: -1 });
customerSchema.index({ updatedAt: -1 });
customerSchema.index({ 'createdBy.userId': 1 });
customerSchema.index({ status: 1 });
customerSchema.index({ 'data.phone': 1 });
customerSchema.index({ 'data.status': 1 });
customerSchema.index({ 'data.salesperson': 1 });
customerSchema.index({ 'data.entryDate': -1 });
customerSchema.index({ 'data.nextFollowUp': 1 });
customerSchema.index({ 'data.customerType': 1 });
customerSchema.index({ 'data.referrer': 1 });
customerSchema.index({ 'data.status': 1, 'data.salesperson': 1 });
customerSchema.index({ 'data.entryDate': -1, 'data.salesperson': 1 });

// "orderDate" is the day the order was confirmed. It is set the first time a lead becomes an Order Confirmed and
// removed if the lead stops being one, so a later edit of an old order is never mistaken for a new order.
const { toDateString } = require('../utils/date');
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
customerSchema.pre('save', function stampOrderDate(next) {
  try {
    if (this.data instanceof Map) {
      const status = this.data.get('status') || this.status;
      if (status === 'Order Confirmed') {
        if (!isDay(this.data.get('orderDate'))) {
          const today = toDateString(new Date());
          const entry = this.data.get('entryDate') || toDateString(this.createdAt);
          // a record typed in afterwards keeps the date of the visit; a lead confirmed now is dated today
          this.data.set('orderDate', (this.isNew || this.$locals.savedStage === 'Order Confirmed') && isDay(entry) && entry <= today ? entry : today);
        }
      } else if (this.data.has('orderDate')) {
        this.data.delete('orderDate');
      }
    }
  } catch (e) {
    // never block a save over a date stamp
  }
  next();
});

module.exports = mongoose.model('Customer', customerSchema);
