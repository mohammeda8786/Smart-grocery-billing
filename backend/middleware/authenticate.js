const jwt = require('jsonwebtoken');
const User = require('../models/User');

const authenticate = async (req, res, next) => {
  const authorization = req.get('authorization') || '';
  const [scheme, token] = authorization.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
    if (!payload || typeof payload === 'string' || typeof payload.sub !== 'string') {
      return res.status(401).json({ message: 'Invalid or expired session' });
    }
  } catch (error) {
    return res.status(401).json({ message: 'Invalid or expired session' });
  }

  try {
    const user = await User.findById(payload.sub).select('_id');
    if (!user) return res.status(401).json({ message: 'Account no longer exists' });
    req.userId = payload.sub;
    return next();
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to verify account' });
  }
};

module.exports = authenticate;
