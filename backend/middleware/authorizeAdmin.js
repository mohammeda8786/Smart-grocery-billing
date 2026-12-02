const User = require('../models/User');

const authorizeAdmin = async (req, res, next) => {
  try {
    const user = await User.findById(req.userId).select('role');
    if (!user) return res.status(401).json({ message: 'Account no longer exists' });
    if (user.role !== 'Admin') {
      return res.status(403).json({ message: 'Developer Admin access required' });
    }
    return next();
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to verify account permissions' });
  }
};

module.exports = authorizeAdmin;
