const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');
const connectDB = require('./config/db');
const User = require('./models/User');
const productsRouter = require('./routes/products');
const billRouter = require('./routes/bill');
const authRouter = require('./routes/auth');
const stockRouter = require('./routes/stock');
const usersRouter = require('./routes/users');
const customersRouter = require('./routes/customers');
const Customer = require('./models/Customer');
const Inventory = require('./models/Inventory');
const StockMovement = require('./models/StockMovement');
const Bill = require('./models/Bill');

dotenv.config();
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be set to a random secret of at least 32 characters');
}

const provisionDeveloperAdmin = async () => {
  const email = process.env.DEVELOPER_EMAIL?.trim().toLowerCase();
  const password = process.env.DEVELOPER_PASSWORD;
  if (!email && !password) return;
  if (!email || !password) {
    throw new Error('Set both DEVELOPER_EMAIL and DEVELOPER_PASSWORD to provision the Developer Admin account');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new Error('DEVELOPER_EMAIL must be a valid email address');
  }
  if (password.length < 8 || password.length > 128) {
    throw new Error('DEVELOPER_PASSWORD must be between 8 and 128 characters');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  let user = await User.findOne({ email });
  if (!user) {
    try {
      await User.create({ name: 'Developer', email, passwordHash, role: 'Admin' });
      return;
    } catch (error) {
      if (error.code !== 11000) throw error;
      user = await User.findOne({ email });
      if (!user) throw error;
    }
  }

  const passwordMatches = typeof user.passwordHash === 'string'
    && await bcrypt.compare(password, user.passwordHash);
  if (user.role !== 'Admin' || !passwordMatches) {
    user.role = 'Admin';
    user.passwordHash = passwordHash;
    await user.save();
  }
};

const app = express();

app.use(cors());
app.use(express.json());

app.use('/api/auth', authRouter);
app.use('/api/products', productsRouter);
app.use('/api/stock', stockRouter);
app.use('/api/users', usersRouter);
app.use('/api/customers', customersRouter);
app.use('/api/send-bill', billRouter);

app.get('/', (req, res) => {
  res.json({ message: 'Grocery billing backend is running' });
});

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await connectDB();
  await provisionDeveloperAdmin();
  try {
    await Bill.collection.dropIndex('invoiceNumber_1');
  } catch (error) {
    if (error.codeName !== 'IndexNotFound' && error.code !== 27) throw error;
  }
  await Promise.all([Inventory.init(), StockMovement.init(), Bill.init(), Customer.init()]);

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
};

startServer().catch((error) => {
  console.error('Server startup failed:', error);
  process.exit(1);
});
