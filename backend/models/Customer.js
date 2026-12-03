const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120,
  },
  phone: {
    type: String,
    required: true,
    match: /^\d{10}$/,
    unique: true,
  },
  normalizedPhone: {
    type: String,
    required: true,
    match: /^\d{10}$/,
    unique: true,
  },
}, { timestamps: true });

module.exports = mongoose.model('Customer', customerSchema);
