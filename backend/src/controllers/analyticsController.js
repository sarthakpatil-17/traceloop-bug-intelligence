const { getAccessibleProjectIds } = require('../middleware/roleMiddleware');
const {
  getDashboardAnalytics,
  getBugAnalytics,
  getProjectAnalytics,
} = require('../services/analyticsService');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');

const dashboard = asyncHandler(async (req, res) => {
  const accessibleIds = await getAccessibleProjectIds(req.user);
  const data = await getDashboardAnalytics(accessibleIds);
  return sendSuccess(res, 200, 'Dashboard analytics retrieved successfully', data);
});

const bugs = asyncHandler(async (req, res) => {
  const accessibleIds = await getAccessibleProjectIds(req.user);
  const data = await getBugAnalytics(accessibleIds);
  return sendSuccess(res, 200, 'Bug analytics retrieved successfully', data);
});

const projects = asyncHandler(async (req, res) => {
  const accessibleIds = await getAccessibleProjectIds(req.user);
  const data = await getProjectAnalytics(accessibleIds);
  return sendSuccess(res, 200, 'Project analytics retrieved successfully', data);
});

module.exports = { dashboard, bugs, projects };
