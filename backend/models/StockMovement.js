const mongoose = require('mongoose');

const stockMovementSchema = new mongoose.Schema({
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true,
    index: true,
  },
  type: {
    type: String,
    enum: ['opening', 'received', 'removed', 'adjusted', 'sale'],
    required: true,
  },
  deltaKg: { type: Number, required: true },
  balanceKg: { type: Number, required: true, min: 0 },
  reason: { type: String, required: true, maxlength: 300 },
  actorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  billRequestId: { type: String, default: '' },
}, { timestamps: { createdAt: true, updatedAt: false } });

stockMovementSchema.index({ createdAt: -1 });

module.exports = mongoose.model('StockMovement', stockMovementSchema);
