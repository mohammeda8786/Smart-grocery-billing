const express = require('express');
const mongoose = require('mongoose');
const Product = require('../models/Product');
const Inventory = require('../models/Inventory');
const StockMovement = require('../models/StockMovement');
const authenticate = require('../middleware/authenticate');
const authorizeAdmin = require('../middleware/authorizeAdmin');
const withTransaction = require('../utils/withTransaction');

const router = express.Router();
const openingStockKg = 100;

router.use(authenticate, authorizeAdmin);

router.get('/', async (req, res) => {
  try {
    const products = await Product.find()
      .select('name tamilName category ratePerKg ratePerPadi')
      .sort({ name: 1 });
    const inventories = await Inventory.find({
      productId: { $in: products.map((product) => product._id) },
    }).select('productId quantityKg');
    const inventoryByProduct = new Map(
      inventories.map((inventory) => [String(inventory.productId), inventory])
    );

    res.json(products.map((product) => {
      const inventory = inventoryByProduct.get(String(product._id));
      return {
        ...product.toObject(),
        quantityKg: inventory?.quantityKg || 0,
        stockInitialized: Boolean(inventory),
      };
    }));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to load stock' });
  }
});

router.get('/movements', async (req, res) => {
  try {
    const filter = {};
    if (req.query.productId) {
      if (!mongoose.Types.ObjectId.isValid(String(req.query.productId))) {
        return res.status(400).json({ message: 'Invalid product id' });
      }
      filter.productId = req.query.productId;
    }

    const movements = await StockMovement.find(filter)
      .populate('productId', 'name tamilName')
      .populate('actorId', 'name')
      .sort({ createdAt: -1 })
      .limit(100);
    return res.json(movements);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to load stock movements' });
  }
});

router.post('/initialize', async (req, res) => {
  try {
    const result = await withTransaction(async (session) => {
      const products = await Product.find().select('_id').session(session);
      let initializedCount = 0;

      for (const product of products) {
        const existing = await Inventory.findOne({ productId: product._id }).session(session);
        if (existing) continue;

        await Inventory.create([{
          productId: product._id,
          quantityKg: openingStockKg,
        }], { session });
        await StockMovement.create([{
          productId: product._id,
          type: 'opening',
          deltaKg: openingStockKg,
          balanceKg: openingStockKg,
          reason: 'Opening stock initialization',
          actorId: req.userId,
        }], { session });
        initializedCount += 1;
      }

      return { initializedCount };
    });

    return res.json({
      message: `Initialized stock for ${result.initializedCount} product(s)`,
      initializedCount: result.initializedCount,
      openingStockKg,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to initialize stock' });
  }
});

router.post('/adjust', async (req, res) => {
  const { productId, type, quantityKg, reason } = req.body || {};
  const amount = Number(quantityKg);
  const normalizedReason = typeof reason === 'string' ? reason.trim() : '';

  if (!mongoose.Types.ObjectId.isValid(String(productId || ''))) {
    return res.status(400).json({ message: 'Choose a valid product' });
  }
  if (!['received', 'removed', 'adjusted'].includes(type)) {
    return res.status(400).json({ message: 'Choose a valid stock action' });
  }
  if (
    quantityKg === undefined
    || quantityKg === null
    || quantityKg === ''
    || !Number.isFinite(amount)
    || amount < 0
    || amount > 1000000
    || Math.abs(amount * 1000 - Math.round(amount * 1000)) > 1e-8
    || (type !== 'adjusted' && amount === 0)
  ) {
    return res.status(400).json({ message: 'Enter a valid stock quantity in kg' });
  }
  if (!normalizedReason || normalizedReason.length > 300) {
    return res.status(400).json({ message: 'Enter a reason up to 300 characters' });
  }

  try {
    const result = await withTransaction(async (session) => {
      const product = await Product.findById(productId).select('name').session(session);
      if (!product) return { status: 404, message: 'Product not found' };

      let inventory = await Inventory.findOne({ productId }).session(session);
      if (!inventory && type !== 'adjusted') {
        return { status: 409, message: 'Initialize stock before recording incoming or outgoing stock' };
      }
      const previousBalanceKg = inventory?.quantityKg || 0;
      if (!inventory) {
        [inventory] = await Inventory.create([{
          productId,
          quantityKg: amount,
        }], { session });
      } else if (type === 'received') {
        inventory.quantityKg += amount;
      } else if (type === 'removed') {
        if (inventory.quantityKg < amount) {
          return { status: 409, message: 'Outgoing quantity exceeds available stock' };
        }
        inventory.quantityKg -= amount;
      } else {
        inventory.quantityKg = amount;
      }

      inventory.quantityKg = Number(inventory.quantityKg.toFixed(3));
      await inventory.save({ session });

      const deltaKg = type === 'received'
        ? amount
        : type === 'removed'
          ? -amount
          : inventory.quantityKg - previousBalanceKg;

      await StockMovement.create([{
        productId,
        type,
        deltaKg: Number(deltaKg.toFixed(3)),
        balanceKg: inventory.quantityKg,
        reason: normalizedReason,
        actorId: req.userId,
      }], { session });

      return {
        productName: product.name,
        quantityKg: inventory.quantityKg,
        previousBalanceKg,
      };
    });

    if (result.status) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.json({ message: 'Stock updated', ...result });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to update stock' });
  }
});

module.exports = router;
