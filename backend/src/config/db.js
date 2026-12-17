const mongoose = require('mongoose');
const { env } = require('./env');

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

/**
 * Connects Mongoose to MongoDB Atlas (or an explicit isolated test URI).
 * Never stores or logs credentials.
 */
const connectDB = async (uriOverride) => {
  const uri = uriOverride || (env.isTest ? env.mongodbTestUri : env.mongodbUri);
  if (!uri) {
    throw new Error('No MongoDB connection URI provided.');
  }

  mongoose.set('strictQuery', true);

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,
  });

  return mongoose.connection;
};

const disconnectDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};

const getDBState = () => READY_STATES[mongoose.connection.readyState] || 'unknown';

module.exports = { connectDB, disconnectDB, getDBState };
