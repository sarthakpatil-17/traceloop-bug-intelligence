const { MongoMemoryReplSet } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { connectDB, disconnectDB } = require('../../src/config/db');

let replSet;

const startTestDB = async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = replSet.getUri('traceloop_test');
  await connectDB(uri);
};

const clearTestDB = async () => {
  const collections = mongoose.connection.collections;
  await Promise.all(Object.values(collections).map((col) => col.deleteMany({})));
};

const stopTestDB = async () => {
  await disconnectDB();
  if (replSet) {
    await replSet.stop();
  }
};

module.exports = {
  startTestDB,
  clearTestDB,
  stopTestDB,
};
