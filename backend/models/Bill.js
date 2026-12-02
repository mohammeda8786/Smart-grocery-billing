const mongoose = require('mongoose');

const billItemSchema = new mongoose.Schema({
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true,
  },
  name: { type: String, required: true },
  tamilName: { type: String, default: '' },
  quantity: { type: Number, required: true, min: 1 },
  weightType: { type: String, enum: ['KG', 'PADI'], required: true },
  rate: { type: Number, required: true, min: 0 },
  total: { type: Number, required: true, min: 0 },
  stockKg: { type: Number, required: true, min: 0 },
});

const billSchema = new mongoose.Schema({
  requestId: { type: String, required: true, unique: true, sparse: true },
  requestDigest: { type: String, required: true },
  customerName: { type: String, default: '' },
  phone: { type: String, default: '' },
  items: { type: [billItemSchema], required: true },
  subtotal: { type: Number, required: true, min: 0 },
  discount: { type: Number, required: true, min: 0 },
  totalAmount: { type: Number, required: true, min: 0 },
  billText: { type: String, required: true },
  whatsappLink: { type: String, default: '' },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
}, { timestamps: true });

module.exports = mongoose.model('Bill', billSchema);
