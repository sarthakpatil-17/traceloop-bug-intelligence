const { Activity } = require('../models/Activity');
const { Bug } = require('../models/Bug');
const { getAccessibleProjectIds, assertProjectAccess } = require('../middleware/roleMiddleware');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');

const getBugActivities = asyncHandler(async (req, res) => {
  const { id: bugId } = req.params;

  const bug = await Bug.findById(bugId);
  if (!bug) {
    throw new ApiError(404, 'Bug not found');
  }

  await assertProjectAccess(req.user, bug.project);

  const activities = await Activity.find({ bug: bug._id })
    .populate('actor', 'name email role')
    .sort({ createdAt: -1 })
    .lean();

  return sendSuccess(res, 200, 'Bug activities retrieved successfully', { activities });
});

const getRecentActivities = asyncHandler(async (req, res) => {
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const accessibleIds = await getAccessibleProjectIds(req.user);

  const filter = {};
  if (accessibleIds !== null) {
    filter.project = { $in: accessibleIds };
  }

  const activities = await Activity.find(filter)
    .populate('actor', 'name email role')
    .populate('project', 'name key')
    .populate('bug', 'bugKey title status isDeleted')
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  return sendSuccess(res, 200, 'Recent activities retrieved successfully', { activities });
});

module.exports = {
  getBugActivities,
  getRecentActivities,
};
