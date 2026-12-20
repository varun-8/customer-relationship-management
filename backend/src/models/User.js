const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  password: {
    type: String,
    required: true,
    minlength: 6,
  },
  role: {
    type: String,
    enum: ['owner', 'admin', 'employee'],
    default: 'employee',
  },
  phone: {
    type: String,
    trim: true,
  },
  // goes up whenever the password changes; sign-ins made with the old password stop working
  passwordVersion: {
    type: Number,
    default: 0,
  },
  active: {
    type: Boolean,
    default: true,
  },
  allowedMenus: {
    type: [String],
    default: ['customers', 'quotations', 'followups', 'mobile-pairing', 'lost'],
  },
  lastLoginAt: {
    type: Date,
    default: null,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  if (!this.isNew) this.passwordVersion = (this.passwordVersion || 0) + 1;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
