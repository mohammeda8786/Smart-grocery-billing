const express = require('express');
const crypto = require('crypto');
const mongoose = require('mongoose');
const authenticate = require('../middleware/authenticate');
const Product = require('../models/Product');
const Inventory = require('../models/Inventory');
const StockMovement = require('../models/StockMovement');
const Bill = require('../models/Bill');
const withTransaction = require('../utils/withTransaction');

const router = express.Router();
const kgPerPadi = 0.75;

router.use(authenticate);

const getTamilUnit = (unit) => {
  if (unit === 'KG') return 'கிலோ';
  if (unit === 'PADI') return 'படி';
  return unit;
};

const roundMoney = (amount) => Math.round((amount + Number.EPSILON) * 100) / 100;

const buildBillMessage = ({ customerName, items, totalAmount }) => {
  const header = 'பொருள் - அளவு - அளவீடு - மொத்தம்';
  const separator = '-----------------------------';

  const rows = items.map((item) => {
    const name = item.tamilName || item.name || '';
    const unit = getTamilUnit(item.weightType);
    return `${name} - ${item.quantity} ${unit} - ₹${item.total.toFixed(2)}`;
  });

  const bodyLines = [
    '```',
    '🛒 Babu Grocery Shop',
    `வாடிக்கையாளர்: ${customerName || 'Walk-in customer'}`,
    '',
    '📄 பில் விவரம்:',
    header,
    separator,
    ...rows,
    separator,
    `மொத்த தொகை: ₹${totalAmount.toFixed(2)}`,
    '',
    '📞 தொடர்புக்கு:',
    '9150803429',
    '9952158568',
    '',
    '🙏 நன்றி! மீண்டும் வருக!',
    '```',
  ];

  return bodyLines.join('\n');
};

const serializeBillResponse = (bill) => ({
  message: 'Bill prepared',
  billId: String(bill._id),
  whatsappLink: bill.whatsappLink,
  billText: bill.billText,
});

const digestRequest = ({ customerName, phone, totalAmount, items }) => crypto
  .createHash('sha256')
  .update(JSON.stringify({ customerName, phone, totalAmount, items }))
  .digest('hex');

router.post('/', async (req, res) => {
  const {
    requestId,
    action = 'send',
    phone: rawPhone = '',
    customerName: rawCustomerName = '',
    items: rawItems,
    totalAmount: rawTotalAmount,
  } = req.body || {};
  const phone = typeof rawPhone === 'string' ? rawPhone.trim() : '';
  const customerName = typeof rawCustomerName === 'string' ? rawCustomerName.trim() : '';

  if (typeof requestId !== 'string' || requestId.length < 16 || requestId.length > 100) {
    return res.status(400).json({ message: 'A valid bill request id is required' });
  }
  if (!['send', 'print'].includes(action)) {
    return res.status(400).json({ message: 'Choose a valid bill action' });
  }
  if (customerName.length > 120 || (phone && !/^\d{10}$/.test(phone))) {
    return res.status(400).json({ message: 'Enter valid customer details' });
  }
  if (action === 'send' && (!customerName || !phone)) {
    return res.status(400).json({ message: 'Customer name and a valid phone are required to send a bill' });
  }
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 100) {
    return res.status(400).json({ message: 'Bill must contain between 1 and 100 items' });
  }

  const items = [];
  for (const item of rawItems) {
    const productId = String(item?.productId || '');
    const quantity = Number(item?.quantity);
    const rate = Number(item?.rate);
    if (
      !mongoose.Types.ObjectId.isValid(productId)
      || !Number.isInteger(quantity)
      || quantity < 1
      || quantity > 100000
      || !['KG', 'PADI'].includes(item?.weightType)
      || !Number.isFinite(rate)
      || rate < 0
      || rate > 1000000
    ) {
      return res.status(400).json({ message: 'Bill contains an invalid product, unit, quantity, or rate' });
    }

    items.push({
      productId,
      quantity,
      weightType: item.weightType,
      rate: roundMoney(rate),
    });
  }

  const subtotal = roundMoney(items.reduce(
    (sum, item) => sum + item.rate * item.quantity,
    0
  ));
  const totalAmount = Number(rawTotalAmount);
  if (!Number.isFinite(totalAmount) || totalAmount < 0 || totalAmount > subtotal + 0.01) {
    return res.status(400).json({ message: 'Bill total is invalid' });
  }
  const normalizedTotal = roundMoney(Math.min(subtotal, totalAmount));
  const discount = roundMoney(subtotal - normalizedTotal);
  const normalizedItems = items.map((item) => ({
    ...item,
    total: roundMoney(item.rate * item.quantity),
  }));
  const requestDigest = digestRequest({
    customerName,
    phone,
    totalAmount: normalizedTotal,
    items: normalizedItems.map(({ productId, quantity, weightType, rate }) => ({
      productId,
      quantity,
      weightType,
      rate,
    })),
  });

  try {
    const existingBill = await Bill.findOne({ requestId });
    if (existingBill) {
      if (existingBill.requestDigest !== requestDigest) {
        return res.status(409).json({ message: 'This bill request id was already used for different bill details' });
      }
      return res.json(serializeBillResponse(existingBill));
    }

    const result = await withTransaction(async (session) => {
      const duplicate = await Bill.findOne({ requestId }).session(session);
      if (duplicate) {
        return duplicate.requestDigest === requestDigest
          ? { bill: duplicate }
          : { status: 409, message: 'This bill request id was already used for different bill details' };
      }

      const productIds = [...new Set(normalizedItems.map((item) => item.productId))];
      const products = await Product.find({ _id: { $in: productIds } })
        .select('name tamilName')
        .session(session);
      const productById = new Map(products.map((product) => [String(product._id), product]));
      if (products.length !== productIds.length) {
        return { status: 400, message: 'One or more products are no longer available' };
      }

      const billItems = normalizedItems.map((item) => {
        const product = productById.get(item.productId);
        const stockKg = item.weightType === 'KG'
          ? item.quantity
          : item.quantity * kgPerPadi;
        return {
          ...item,
          name: product.name,
          tamilName: product.tamilName || '',
          stockKg,
        };
      });
      const requiredByProduct = new Map();
      for (const item of billItems) {
        const key = item.productId;
        requiredByProduct.set(key, (requiredByProduct.get(key) || 0) + item.stockKg);
      }

      const inventories = await Inventory.find({
        productId: { $in: productIds },
      }).session(session);
      const inventoryByProduct = new Map(
        inventories.map((inventory) => [String(inventory.productId), inventory])
      );
      for (const productId of productIds) {
        const product = productById.get(productId);
        const inventory = inventoryByProduct.get(productId);
        if (!inventory) {
          return {
            status: 409,
            message: `Stock is not initialized for ${product.name}. Open Stock Management and initialize stock.`,
          };
        }
        if (inventory.quantityKg < requiredByProduct.get(productId)) {
          return {
            status: 409,
            message: `Insufficient stock for ${product.name}. Available: ${inventory.quantityKg} kg.`,
          };
        }
      }

      for (const [productId, quantityKg] of requiredByProduct) {
        const inventory = inventoryByProduct.get(productId);
        inventory.quantityKg = Number((inventory.quantityKg - quantityKg).toFixed(3));
        await inventory.save({ session });
        await StockMovement.create([{
          productId,
          type: 'sale',
          deltaKg: Number((-quantityKg).toFixed(3)),
          balanceKg: inventory.quantityKg,
          reason: `Bill ${requestId}`,
          actorId: req.userId,
          billRequestId: requestId,
        }], { session });
      }

      const billText = buildBillMessage({
        customerName,
        items: billItems,
        totalAmount: normalizedTotal,
      });
      const whatsappLink = phone
        ? `https://wa.me/91${phone}?text=${encodeURIComponent(billText)}`
        : '';
      const [bill] = await Bill.create([{
        requestId,
        requestDigest,
        customerName,
        phone,
        items: billItems,
        subtotal,
        discount,
        totalAmount: normalizedTotal,
        billText,
        whatsappLink,
        createdBy: req.userId,
      }], { session });

      return { bill };
    });

    if (result.status) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.json(serializeBillResponse(result.bill));
  } catch (error) {
    if (error.code === 11000) {
      try {
        const existingBill = await Bill.findOne({ requestId });
        if (existingBill?.requestDigest === requestDigest) {
          return res.json(serializeBillResponse(existingBill));
        }
        if (existingBill) {
          return res.status(409).json({ message: 'This bill request id was already used for different bill details' });
        }
      } catch (lookupError) {
        console.error(lookupError);
        return res.status(500).json({ message: 'Unable to verify the bill request' });
      }
    }
    console.error(error);
    return res.status(500).json({ message: 'Failed to complete bill and update stock' });
  }
});

module.exports = router;
