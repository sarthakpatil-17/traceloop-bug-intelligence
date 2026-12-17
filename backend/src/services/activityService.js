const { Activity } = require('../models/Activity');

/**
 * Records an immutable backend-generated audit activity entry.
 * Supports optional Mongoose session for transactional consistency.
 */
const logActivity = async (
  { project, bug = null, actor, actionType, description, metadata = {} },
  session = null
) => {
  const doc = {
    project,
    bug,
    actor,
    actionType,
    description,
    metadata,
  };

  if (session) {
    const [created] = await Activity.create([doc], { session });
    return created;
  }

  return Activity.create(doc);
};

module.exports = { logActivity };
