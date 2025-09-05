const mongoose = require('mongoose');
const logger = require('./logger');

const connectDB = async () => {
  try {
    const connect = await mongoose.connect(process.env.MONGO_URI);
    if (!connect) {
      logger.error('[Database] : Failed to connect to MongoDB');
      process.exit(1);
    }
    logger.info(`[Database] : MongoDB Connected: ${connect.connection.host}`);
  } catch (error) {
    logger.error(error);
    process.exit(1);
  }
};
module.exports = connectDB;
