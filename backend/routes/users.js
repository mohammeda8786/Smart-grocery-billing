const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const authenticate = require('../middleware/authenticate');
const authorizeAdmin = require('../middleware/authorizeAdmin');

const router = express.Router();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const roles = ['Admin', 'User'];

router.use(authenticate, authorizeAdmin);

const serializeUser = (user) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  role: user.role || 'User',
  createdAt: user.createdAt,
});

const getValidatedDetails = ({ name, email, role }) => {
  const normalizedName = typeof name === 'string' ? name.trim() : '';
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

  if (!normalizedName || normalizedName.length > 80) {
    return { error: 'Name must be between 1 and 80 characters' };
  }
  if (normalizedEmail.length > 254 || !emailPattern.test(normalizedEmail)) {
    return { error: 'Enter a valid email address' };
  }
  if (!roles.includes(role)) {
    return { error: 'Choose a valid account role' };
  }
  return { name: normalizedName, email: normalizedEmail, role };
};

const isConfiguredDeveloper = (user) => (
  user.email === process.env.DEVELOPER_EMAIL?.trim().toLowerCase()
);

router.get('/', async (req, res) => {
  try {
    const users = await User.find()
      .select('name email role createdAt')
      .sort({ createdAt: -1 });
    return res.json(users.map(serializeUser));
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to load accounts' });
  }
});

router.post('/', async (req, res) => {
  const details = getValidatedDetails(req.body || {});
  const { password } = req.body || {};
  if (details.error) return res.status(400).json({ message: details.error });
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return res.status(400).json({ message: 'Password must be between 8 and 128 characters' });
  }

  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ ...details, passwordHash });
    return res.status(201).json(serializeUser(user));
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'An account with this email already exists' });
    }
    console.error(error);
    return res.status(500).json({ message: 'Unable to create account' });
  }
});

router.patch('/:id', async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ message: 'Invalid account id' });
  }
  const details = getValidatedDetails(req.body || {});
  if (details.error) return res.status(400).json({ message: details.error });

  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'Account not found' });
    if (user.id === req.userId && details.role !== 'Admin') {
      return res.status(409).json({ message: 'You cannot remove your own admin access' });
    }
    if (isConfiguredDeveloper(user) && details.email !== user.email) {
      return res.status(409).json({ message: 'The configured Developer Admin email cannot be changed' });
    }
    if (isConfiguredDeveloper(user) && details.role !== 'Admin') {
      return res.status(409).json({ message: 'The configured Developer Admin must remain an admin' });
    }
    if (user.role === 'Admin' && details.role !== 'Admin') {
      const adminCount = await User.countDocuments({ role: 'Admin' });
      if (adminCount <= 1) {
        return res.status(409).json({ message: 'At least one admin account must remain' });
      }
    }

    user.name = details.name;
    user.email = details.email;
    user.role = details.role;
    await user.save();
    return res.json(serializeUser(user));
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'An account with this email already exists' });
    }
    console.error(error);
    return res.status(500).json({ message: 'Unable to update account' });
  }
});

router.patch('/:id/password', async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ message: 'Invalid account id' });
  }
  const { password } = req.body || {};
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return res.status(400).json({ message: 'Password must be between 8 and 128 characters' });
  }

  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'Account not found' });
    if (isConfiguredDeveloper(user)) {
      return res.status(409).json({
        message: 'Change DEVELOPER_PASSWORD in the backend environment and redeploy to reset this account',
      });
    }
    user.passwordHash = await bcrypt.hash(password, 12);
    await user.save();
    return res.json({ message: 'Password reset successfully' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to reset password' });
  }
});

router.delete('/:id', async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ message: 'Invalid account id' });
  }
  if (req.params.id === req.userId) {
    return res.status(409).json({ message: 'You cannot delete your own account' });
  }

  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'Account not found' });
    if (isConfiguredDeveloper(user)) {
      return res.status(409).json({ message: 'The configured Developer Admin account cannot be deleted' });
    }
    if (user.role === 'Admin') {
      const adminCount = await User.countDocuments({ role: 'Admin' });
      if (adminCount <= 1) {
        return res.status(409).json({ message: 'At least one admin account must remain' });
      }
    }

    await user.deleteOne();
    return res.json({ message: 'Account deleted successfully' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to delete account' });
  }
});

module.exports = router;
