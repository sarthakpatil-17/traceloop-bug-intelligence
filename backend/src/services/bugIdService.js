const mongoose = require('mongoose');
const Counter = require('../models/Counter');

/**
 * Generates an atomic sequential bug identifier per project (e.g., PAY-001).
 * Uses findOneAndUpdate with $inc so concurrent requests never produce duplicate keys.
 */
const generateNextBugKey = async (project, session = null) => {
  const counterId = `bug_${project._id.toString()}`;
  const counter = await Counter.findOneAndUpdate(
    { _id: counterId },
    { $inc: { seq: 1 } },
    {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
      session: session || undefined,
    }
  );

  const padded = String(counter.seq).padStart(3, '0');
  return `${project.key}-${padded}`;
};

/**
 * Runs multi-document database work inside a Mongoose transaction when connected
 * to a replica set (MongoDB Atlas or MongoMemoryReplSet).
 * Gracefully falls back on standalone dev instances that lack replica-set oplogs.
 */
const runInTransaction = async (work) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (err) {
    const isStandaloneError =
      err?.code === 20 ||
      err?.codeName === 'IllegalOperation' ||
      (typeof err?.message === 'string' &&
        err.message.includes('Transaction numbers are only allowed on a replica set'));

    if (isStandaloneError) {
      return work(null);
    }
    throw err;
  } finally {
    await session.endSession();
  }
};

module.exports = {
  generateNextBugKey,
  runInTransaction,
};
