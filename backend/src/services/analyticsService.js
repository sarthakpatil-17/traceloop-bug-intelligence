const { Bug, BUG_SEVERITIES, BUG_STATUSES, BUG_PRIORITIES } = require('../models/Bug');
const { Project } = require('../models/Project');

const buildBugScopeMatch = (accessibleProjectIds) => {
  const match = { isDeleted: false };
  if (accessibleProjectIds !== null) {
    match.project = { $in: accessibleProjectIds };
  }
  return match;
};

const normalizeBucketCounts = (orderedKeys, aggResults) => {
  const map = new Map(aggResults.map((item) => [item._id, item.count]));
  return orderedKeys.map((key) => ({
    name: key,
    count: map.get(key) || 0,
  }));
};

const getResolutionSummaryMetrics = async (match) => {
  const [result] = await Bug.aggregate([
    {
      $match: {
        ...match,
        status: { $in: ['Resolved', 'Closed'] },
        resolvedAt: { $ne: null },
      },
    },
    {
      $project: {
        resolutionHours: {
          $divide: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 1000 * 60 * 60],
        },
      },
    },
    {
      $group: {
        _id: null,
        avgHours: { $avg: '$resolutionHours' },
        count: { $sum: 1 },
      },
    },
  ]);

  return {
    avgResolutionTimeHours: result ? Number(result.avgHours.toFixed(2)) : 0,
    measuredResolvedCount: result ? result.count : 0,
  };
};

const getDashboardAnalytics = async (accessibleProjectIds) => {
  const bugMatch = buildBugScopeMatch(accessibleProjectIds);
  const projectFilter = accessibleProjectIds !== null ? { _id: { $in: accessibleProjectIds } } : {};

  const [
    totalProjects,
    severityAgg,
    statusAgg,
    resolutionMetrics,
    recentBugs,
    recentlyUpdatedBugs,
  ] = await Promise.all([
    Project.countDocuments(projectFilter),
    Bug.aggregate([
      { $match: bugMatch },
      { $group: { _id: '$severity', count: { $sum: 1 } } },
    ]),
    Bug.aggregate([
      { $match: bugMatch },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    getResolutionSummaryMetrics(bugMatch),
    Bug.find(bugMatch)
      .populate('project', 'name key')
      .populate('reporter', 'name')
      .populate('assignee', 'name')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
    Bug.find(bugMatch)
      .populate('project', 'name key')
      .populate('assignee', 'name')
      .sort({ updatedAt: -1 })
      .limit(5)
      .lean(),
  ]);

  const bySeverity = normalizeBucketCounts(BUG_SEVERITIES, severityAgg);
  const byStatus = normalizeBucketCounts(BUG_STATUSES, statusAgg);

  const statusMap = new Map(byStatus.map((s) => [s.name, s.count]));
  const severityMap = new Map(bySeverity.map((s) => [s.name, s.count]));

  const totalBugs = byStatus.reduce((acc, s) => acc + s.count, 0);
  const openBugs = (statusMap.get('Open') || 0) + (statusMap.get('Reopened') || 0);
  const inProgressBugs = (statusMap.get('In Progress') || 0) + (statusMap.get('In Review') || 0);
  const resolvedBugs = (statusMap.get('Resolved') || 0) + (statusMap.get('Closed') || 0);
  const criticalBugs = severityMap.get('Critical') || 0;
  const resolutionRatePercent = totalBugs > 0 ? Number(((resolvedBugs / totalBugs) * 100).toFixed(1)) : 0;

  return {
    summary: {
      totalProjects,
      totalBugs,
      openBugs,
      inProgressBugs,
      resolvedBugs,
      criticalBugs,
    },
    bySeverity,
    byStatus,
    resolutionStats: {
      resolvedCount: resolvedBugs,
      unresolvedCount: totalBugs - resolvedBugs,
      resolutionRatePercent,
      avgResolutionTimeHours: resolutionMetrics.avgResolutionTimeHours,
    },
    recentBugs,
    recentlyUpdatedBugs,
  };
};

const getBugAnalytics = async (accessibleProjectIds) => {
  const bugMatch = buildBugScopeMatch(accessibleProjectIds);

  const [severityAgg, statusAgg, priorityAgg, developerWorkload, resolutionMetrics, recentBugs] =
    await Promise.all([
      Bug.aggregate([
        { $match: bugMatch },
        { $group: { _id: '$severity', count: { $sum: 1 } } },
      ]),
      Bug.aggregate([
        { $match: bugMatch },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Bug.aggregate([
        { $match: bugMatch },
        { $group: { _id: '$priority', count: { $sum: 1 } } },
      ]),
      Bug.aggregate([
        { $match: { ...bugMatch, assignee: { $ne: null } } },
        {
          $group: {
            _id: '$assignee',
            totalAssigned: { $sum: 1 },
            openCount: {
              $sum: {
                $cond: [
                  { $in: ['$status', ['Open', 'In Progress', 'In Review', 'Reopened']] },
                  1,
                  0,
                ],
              },
            },
            resolvedCount: {
              $sum: {
                $cond: [{ $in: ['$status', ['Resolved', 'Closed']] }, 1, 0],
              },
            },
          },
        },
        {
          $lookup: {
            from: 'users',
            localField: '_id',
            foreignField: '_id',
            as: 'developer',
          },
        },
        { $unwind: '$developer' },
        {
          $project: {
            _id: 0,
            developerId: '$_id',
            name: '$developer.name',
            email: '$developer.email',
            role: '$developer.role',
            totalAssigned: 1,
            openCount: 1,
            resolvedCount: 1,
          },
        },
        { $sort: { totalAssigned: -1 } },
      ]),
      getResolutionSummaryMetrics(bugMatch),
      Bug.find(bugMatch)
        .populate('project', 'name key')
        .populate('reporter', 'name')
        .populate('assignee', 'name')
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
    ]);

  const bySeverity = normalizeBucketCounts(BUG_SEVERITIES, severityAgg);
  const byStatus = normalizeBucketCounts(BUG_STATUSES, statusAgg);
  const byPriority = normalizeBucketCounts(BUG_PRIORITIES, priorityAgg);

  const resolvedCount = byStatus
    .filter((s) => s.name === 'Resolved' || s.name === 'Closed')
    .reduce((sum, s) => sum + s.count, 0);
  const totalBugs = byStatus.reduce((sum, s) => sum + s.count, 0);

  return {
    bySeverity,
    byStatus,
    byPriority,
    developerWorkload,
    resolvedVsUnresolved: [
      { name: 'Resolved', count: resolvedCount },
      { name: 'Unresolved', count: totalBugs - resolvedCount },
    ],
    avgResolutionTimeHours: resolutionMetrics.avgResolutionTimeHours,
    resolutionTimeDefinition:
      'Mean duration in hours between bug creation (createdAt) and resolution (resolvedAt) across all resolved/closed bugs.',
    recentBugs,
  };
};

const getProjectAnalytics = async (accessibleProjectIds) => {
  const projectFilter = accessibleProjectIds !== null ? { _id: { $in: accessibleProjectIds } } : {};
  const bugMatch = buildBugScopeMatch(accessibleProjectIds);

  const [projects, projectAgg] = await Promise.all([
    Project.find(projectFilter).select('name key status').sort({ name: 1 }).lean(),
    Bug.aggregate([
      { $match: bugMatch },
      {
        $group: {
          _id: '$project',
          totalBugs: { $sum: 1 },
          openBugs: {
            $sum: {
              $cond: [
                { $in: ['$status', ['Open', 'In Progress', 'In Review', 'Reopened']] },
                1,
                0,
              ],
            },
          },
          resolvedBugs: {
            $sum: {
              $cond: [{ $in: ['$status', ['Resolved', 'Closed']] }, 1, 0],
            },
          },
          criticalBugs: {
            $sum: {
              $cond: [{ $eq: ['$severity', 'Critical'] }, 1, 0],
            },
          },
          avgResolutionHours: {
            $avg: {
              $cond: [
                {
                  $and: [
                    { $in: ['$status', ['Resolved', 'Closed']] },
                    { $ne: ['$resolvedAt', null] },
                  ],
                },
                { $divide: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 1000 * 60 * 60] },
                null,
              ],
            },
          },
        },
      },
    ]),
  ]);

  const aggMap = new Map(projectAgg.map((item) => [item._id.toString(), item]));

  const breakdown = projects.map((proj) => {
    const stats = aggMap.get(proj._id.toString());
    return {
      projectId: proj._id,
      name: proj.name,
      key: proj.key,
      status: proj.status,
      totalBugs: stats?.totalBugs || 0,
      openBugs: stats?.openBugs || 0,
      resolvedBugs: stats?.resolvedBugs || 0,
      criticalBugs: stats?.criticalBugs || 0,
      avgResolutionTimeHours:
        stats?.avgResolutionHours !== null && stats?.avgResolutionHours !== undefined
          ? Number(stats.avgResolutionHours.toFixed(2))
          : 0,
    };
  });

  return { projects: breakdown };
};

module.exports = {
  getDashboardAnalytics,
  getBugAnalytics,
  getProjectAnalytics,
};
