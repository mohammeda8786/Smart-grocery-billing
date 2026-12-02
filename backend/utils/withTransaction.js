const mongoose = require('mongoose');

const withTransaction = async (operation) => {
  const session = await mongoose.startSession();
  let result;
  try {
    try {
      await session.withTransaction(async () => {
        result = await operation(session);
      });
    } catch (error) {
      const transactionUnsupported =
        error?.code === 20 ||
        /replica set|transaction numbers|not supported.*transaction/i.test(error?.message || '');

      if (!transactionUnsupported) throw error;

      result = await operation(null);
    }
    return result;
  } finally {
    await session.endSession();
  }
};

module.exports = withTransaction;
