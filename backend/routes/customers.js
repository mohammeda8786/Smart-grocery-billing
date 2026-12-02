const express = require('express');
const Bill = require('../models/Bill');
const Customer = require('../models/Customer');
const authenticate = require('../middleware/authenticate');
const authorizeAdmin = require('../middleware/authorizeAdmin');

const router = express.Router();

router.use(authenticate, authorizeAdmin);

router.get('/', async (req, res) => {
  try {
    const [customers, billSummaries] = await Promise.all([
      Customer.find().select('name phone normalizedPhone createdAt').sort({ name: 1 }),
      Bill.aggregate([
        { $match: { phone: /^\d{10}$/ } },
        { $sort: { createdAt: -1 } },
        {
          $group: {
            _id: '$phone',
            name: { $first: '$customerName' },
            billCount: { $sum: 1 },
            totalSpend: { $sum: '$totalAmount' },
            lastPurchase: { $max: '$createdAt' },
          },
        },
      ]),
    ]);

    const summariesByPhone = new Map(
      billSummaries.map((summary) => [summary._id, summary])
    );
    const customersByPhone = new Map();

    for (const customer of customers) {
      const summary = summariesByPhone.get(customer.normalizedPhone);
      customersByPhone.set(customer.normalizedPhone, {
        id: String(customer._id),
        name: customer.name,
        phone: customer.phone,
        billCount: summary?.billCount || 0,
        totalSpend: summary?.totalSpend || 0,
        lastPurchase: summary?.lastPurchase || null,
        createdAt: customer.createdAt,
      });
    }

    for (const summary of billSummaries) {
      if (customersByPhone.has(summary._id)) continue;
      customersByPhone.set(summary._id, {
        id: `phone-${summary._id}`,
        name: summary.name || 'Customer',
        phone: summary._id,
        billCount: summary.billCount,
        totalSpend: summary.totalSpend,
        lastPurchase: summary.lastPurchase,
        createdAt: summary.lastPurchase,
      });
    }

    return res.json([...customersByPhone.values()].sort((first, second) => (
      first.name.localeCompare(second.name)
    )));
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to load CRM customers' });
  }
});

router.post('/', async (req, res) => {
  const rawName = req.body?.name;
  const rawPhone = req.body?.phone;
  const name = typeof rawName === 'string' ? rawName.trim() : '';
  const phone = typeof rawPhone === 'string' ? rawPhone.trim() : '';

  if (!name || name.length > 120) {
    return res.status(400).json({ message: 'Customer name must be between 1 and 120 characters' });
  }
  if (!/^\d{10}$/.test(phone)) {
    return res.status(400).json({ message: 'Enter a valid 10-digit phone number' });
  }

  try {
    const customer = await Customer.create({
      name,
      phone,
      normalizedPhone: phone,
    });
    return res.status(201).json({
      id: String(customer._id),
      name: customer.name,
      phone: customer.phone,
      billCount: 0,
      totalSpend: 0,
      lastPurchase: null,
      createdAt: customer.createdAt,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'A customer with this phone number already exists' });
    }
    console.error(error);
    return res.status(500).json({ message: 'Unable to create customer' });
  }
});

router.get('/:phone/history', async (req, res) => {
  const { phone } = req.params;
  if (!/^\d{10}$/.test(phone)) {
    return res.status(400).json({ message: 'Invalid customer phone number' });
  }

  try {
    const bills = await Bill.find({ phone })
      .select('customerName phone items subtotal discount totalAmount createdAt')
      .sort({ createdAt: -1 });
    return res.json(bills.map((bill) => ({
      id: String(bill._id),
      customerName: bill.customerName,
      phone: bill.phone,
      items: bill.items.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        weightType: item.weightType,
        total: item.total,
      })),
      subtotal: bill.subtotal,
      discount: bill.discount,
      totalAmount: bill.totalAmount,
      createdAt: bill.createdAt,
    })));
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to load customer purchase history' });
  }
});

module.exports = router;
