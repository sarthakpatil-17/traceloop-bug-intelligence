const mongoose = require('mongoose');
const { Bug } = require('../models/Bug');
const { User } = require('../models/User');
const { getAccessibleProjectIds, assertProjectAccess } = require('../middleware/roleMiddleware');
const { generateNextBugKey, runInTransaction } = require('../services/bugIdService');
const { findPossibleDuplicates } = require('../services/duplicateDetectionService');
const { logActivity } = require('../services/activityService');
const { removeUploadedFile } = require('../middleware/uploadMiddleware');
const { validateStatusTransition } = require('../utils/statusTransitions');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');

const populateBugQuery = (query) =>
  query
    .populate('project', 'name key status')
    .populate('reporter', 'name email role')
    .populate('assignee', 'name email role');

const checkDuplicates = asyncHandler(async (req, res) => {
  const { projectId, title, description = '', threshold } = req.body;
  await assertProjectAccess(req.user, projectId);

  const result = await findPossibleDuplicates({
    projectId,
    title,
    description,
    threshold,
  });

  return sendSuccess(
    res,
    200,
    result.matches.length > 0
      ? 'Possible similar bugs found (advisory suggestions only)'
      : 'No similar open bugs detected',
    {
      advisoryOnly: true,
      threshold: result.threshold,
      matches: result.matches,
    }
  );
});

const createBug = asyncHandler(async (req, res) => {
  const {
    projectId,
    title,
    description,
    severity,
    priority,
    assigneeId,
    environment,
    stepsToReproduce,
    expectedResult,
    actualResult,
    browserOs,
  } = req.body;

  try {
    const project = await assertProjectAccess(req.user, projectId);

    let resolvedAssignee = null;
    if (assigneeId) {
      const assigneeUser = await User.findOne({ _id: assigneeId, isActive: true });
      if (!assigneeUser) {
        throw new ApiError(404, 'Assigned user not found or inactive');
      }
      if (!project.hasMember(assigneeUser._id) && assigneeUser.role !== 'Admin') {
        throw new ApiError(400, 'Assignee must be a member of the selected project');
      }
      resolvedAssignee = assigneeUser._id;
    }

    const createdBug = await runInTransaction(async (session) => {
      const bugKey = await generateNextBugKey(project, session);

      const bugPayload = {
        bugKey,
        title,
        description,
        project: project._id,
        severity: severity || 'Medium',
        priority: priority || 'Normal',
        status: 'Open',
        reporter: req.user._id,
        assignee: resolvedAssignee,
        environment: environment || 'Development',
        stepsToReproduce,
        expectedResult,
        actualResult,
        browserOs: browserOs || '',
        attachment: req.validatedAttachment || null,
      };

      const [bug] = await Bug.create([bugPayload], session ? { session } : undefined);

      await logActivity(
        {
          project: project._id,
          bug: bug._id,
          actor: req.user._id,
          actionType: 'BUG_CREATED',
          description: `Reported ${bug.bugKey}: ${bug.title}`,
          metadata: { bugKey: bug.bugKey, severity: bug.severity, priority: bug.priority },
        },
        session
      );

      if (resolvedAssignee) {
        await logActivity(
          {
            project: project._id,
            bug: bug._id,
            actor: req.user._id,
            actionType: 'BUG_ASSIGNED',
            description: `Assigned ${bug.bugKey} on creation`,
            metadata: { assigneeId: resolvedAssignee.toString() },
          },
          session
        );
      }

      return bug;
    });

    const populated = await populateBugQuery(Bug.findById(createdBug._id));
    return sendSuccess(res, 201, 'Bug created successfully', { bug: populated });
  } catch (err) {
    if (req.validatedAttachment?.filename) {
      await removeUploadedFile(req.validatedAttachment.filename);
    }
    throw err;
  }
});

const getBugs = asyncHandler(async (req, res) => {
  const {
    project,
    status,
    severity,
    priority,
    assignee,
    reporter,
    search,
    sortBy = 'createdAt',
    sortOrder = 'desc',
    page = 1,
    limit = 20,
  } = req.query;

  const accessibleIds = await getAccessibleProjectIds(req.user);
  const match = { isDeleted: false };

  if (project) {
    if (!mongoose.Types.ObjectId.isValid(project)) {
      throw new ApiError(400, 'Invalid project filter ID');
    }
    const projectObjId = new mongoose.Types.ObjectId(project);
    if (accessibleIds !== null && !accessibleIds.some((id) => id.equals(projectObjId))) {
      throw new ApiError(403, 'You do not have access to this project');
    }
    match.project = projectObjId;
  } else if (accessibleIds !== null) {
    match.project = { $in: accessibleIds };
  }

  if (status) match.status = status;
  if (severity) match.severity = severity;
  if (priority) match.priority = priority;
  if (assignee) {
    if (assignee === 'unassigned') {
      match.assignee = null;
    } else if (mongoose.Types.ObjectId.isValid(assignee)) {
      match.assignee = new mongoose.Types.ObjectId(assignee);
    } else {
      throw new ApiError(400, 'Invalid assignee filter ID');
    }
  }
  if (reporter) {
    if (!mongoose.Types.ObjectId.isValid(reporter)) {
      throw new ApiError(400, 'Invalid reporter filter ID');
    }
    match.reporter = new mongoose.Types.ObjectId(reporter);
  }

  if (search && search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    match.$or = [{ bugKey: regex }, { title: regex }, { description: regex }];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));
  const skip = (pageNum - 1) * limitNum;
  const dir = sortOrder === 'asc' ? 1 : -1;

  let bugs;
  if (sortBy === 'priority' || sortBy === 'severity') {
    const rankExpr =
      sortBy === 'priority'
        ? {
            $switch: {
              branches: [
                { case: { $eq: ['$priority', 'Urgent'] }, then: 4 },
                { case: { $eq: ['$priority', 'High'] }, then: 3 },
                { case: { $eq: ['$priority', 'Normal'] }, then: 2 },
                { case: { $eq: ['$priority', 'Low'] }, then: 1 },
              ],
              default: 0,
            },
          }
        : {
            $switch: {
              branches: [
                { case: { $eq: ['$severity', 'Critical'] }, then: 4 },
                { case: { $eq: ['$severity', 'High'] }, then: 3 },
                { case: { $eq: ['$severity', 'Medium'] }, then: 2 },
                { case: { $eq: ['$severity', 'Low'] }, then: 1 },
              ],
              default: 0,
            },
          };

    const ranked = await Bug.aggregate([
      { $match: match },
      { $addFields: { _sortRank: rankExpr } },
      { $sort: { _sortRank: dir, createdAt: -1 } },
      { $skip: skip },
      { $limit: limitNum },
      { $project: { _id: 1 } },
    ]);

    const orderedIds = ranked.map((r) => r._id);
    const docs = await populateBugQuery(Bug.find({ _id: { $in: orderedIds } })).lean();
    const docMap = new Map(docs.map((d) => [d._id.toString(), d]));
    bugs = orderedIds.map((id) => docMap.get(id.toString())).filter(Boolean);
  } else {
    const sortField = ['createdAt', 'updatedAt'].includes(sortBy) ? sortBy : 'createdAt';
    bugs = await populateBugQuery(Bug.find(match))
      .sort({ [sortField]: dir })
      .skip(skip)
      .limit(limitNum)
      .lean();
  }

  const total = await Bug.countDocuments(match);

  return sendSuccess(res, 200, 'Bugs retrieved successfully', {
    bugs,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum) || 1,
    },
  });
});

const getBugById = asyncHandler(async (req, res) => {
  const bug = await populateBugQuery(Bug.findOne({ _id: req.params.id, isDeleted: false }));
  if (!bug) {
    throw new ApiError(404, 'Bug not found');
  }

  await assertProjectAccess(req.user, bug.project._id || bug.project);

  return sendSuccess(res, 200, 'Bug retrieved successfully', { bug });
});

const updateBug = asyncHandler(async (req, res) => {
  const bug = await Bug.findOne({ _id: req.params.id, isDeleted: false });
  if (!bug) {
    throw new ApiError(404, 'Bug not found');
  }

  await assertProjectAccess(req.user, bug.project);

  const isAdmin = req.user.role === 'Admin';
  const isReporter = bug.reporter.toString() === req.user._id.toString();
  const isAssignee = bug.assignee && bug.assignee.toString() === req.user._id.toString();

  if (!isAdmin && !isReporter && !isAssignee) {
    throw new ApiError(403, 'Only Admin, bug reporter, or assigned developer can edit this bug');
  }

  const editableFields = [
    'title',
    'description',
    'severity',
    'priority',
    'environment',
    'stepsToReproduce',
    'expectedResult',
    'actualResult',
    'browserOs',
  ];

  const prevSeverity = bug.severity;
  const prevPriority = bug.priority;
  const updatedFields = [];

  for (const field of editableFields) {
    if (req.body[field] !== undefined && req.body[field] !== bug[field]) {
      bug[field] = req.body[field];
      updatedFields.push(field);
    }
  }

  if (updatedFields.length === 0) {
    const unchanged = await populateBugQuery(Bug.findById(bug._id));
    return sendSuccess(res, 200, 'No changes detected', { bug: unchanged });
  }

  await bug.save();

  if (updatedFields.includes('severity')) {
    await logActivity({
      project: bug.project,
      bug: bug._id,
      actor: req.user._id,
      actionType: 'SEVERITY_CHANGED',
      description: `Changed severity of ${bug.bugKey} from ${prevSeverity} to ${bug.severity}`,
      metadata: { from: prevSeverity, to: bug.severity },
    });
  }

  if (updatedFields.includes('priority')) {
    await logActivity({
      project: bug.project,
      bug: bug._id,
      actor: req.user._id,
      actionType: 'PRIORITY_CHANGED',
      description: `Changed priority of ${bug.bugKey} from ${prevPriority} to ${bug.priority}`,
      metadata: { from: prevPriority, to: bug.priority },
    });
  }

  const otherFields = updatedFields.filter((f) => f !== 'severity' && f !== 'priority');
  if (otherFields.length > 0) {
    await logActivity({
      project: bug.project,
      bug: bug._id,
      actor: req.user._id,
      actionType: 'BUG_UPDATED',
      description: `Updated ${otherFields.join(', ')} on ${bug.bugKey}`,
      metadata: { fields: otherFields },
    });
  }

  const populated = await populateBugQuery(Bug.findById(bug._id));
  return sendSuccess(res, 200, 'Bug updated successfully', { bug: populated });
});

const updateBugStatus = asyncHandler(async (req, res) => {
  const { status, resolutionSummary } = req.body;
  const bug = await Bug.findOne({ _id: req.params.id, isDeleted: false });
  if (!bug) {
    throw new ApiError(404, 'Bug not found');
  }

  await assertProjectAccess(req.user, bug.project);

  validateStatusTransition({
    currentStatus: bug.status,
    nextStatus: status,
    userRole: req.user.role,
    resolutionSummary,
  });

  const previousStatus = bug.status;
  bug.status = status;

  if (status === 'Resolved') {
    bug.resolutionSummary = resolutionSummary.trim();
    bug.resolvedAt = new Date();
  } else if (status === 'Reopened') {
    bug.resolvedAt = null;
  }

  await bug.save();

  let actionType = 'STATUS_CHANGED';
  if (status === 'Resolved') actionType = 'BUG_RESOLVED';
  if (status === 'Reopened') actionType = 'BUG_REOPENED';

  await logActivity({
    project: bug.project,
    bug: bug._id,
    actor: req.user._id,
    actionType,
    description: `Changed status of ${bug.bugKey} from ${previousStatus} to ${status}`,
    metadata: {
      from: previousStatus,
      to: status,
      ...(status === 'Resolved' ? { resolutionSummary: bug.resolutionSummary } : {}),
    },
  });

  const populated = await populateBugQuery(Bug.findById(bug._id));
  return sendSuccess(res, 200, 'Bug status updated successfully', { bug: populated });
});

const assignBug = asyncHandler(async (req, res) => {
  const { assigneeId } = req.body;
  const bug = await Bug.findOne({ _id: req.params.id, isDeleted: false });
  if (!bug) {
    throw new ApiError(404, 'Bug not found');
  }

  const project = await assertProjectAccess(req.user, bug.project);

  let assigneeUser = null;
  if (assigneeId) {
    assigneeUser = await User.findOne({ _id: assigneeId, isActive: true });
    if (!assigneeUser) {
      throw new ApiError(404, 'Assignee user not found or inactive');
    }
    if (!project.hasMember(assigneeUser._id) && assigneeUser.role !== 'Admin') {
      throw new ApiError(400, 'Assignee must be a member of this project');
    }
    bug.assignee = assigneeUser._id;
  } else {
    bug.assignee = null;
  }

  await bug.save();

  await logActivity({
    project: bug.project,
    bug: bug._id,
    actor: req.user._id,
    actionType: 'BUG_ASSIGNED',
    description: assigneeUser
      ? `Assigned ${bug.bugKey} to ${assigneeUser.name}`
      : `Unassigned ${bug.bugKey}`,
    metadata: { assigneeId: assigneeUser ? assigneeUser._id.toString() : null },
  });

  const populated = await populateBugQuery(Bug.findById(bug._id));
  return sendSuccess(res, 200, 'Bug assignment updated successfully', { bug: populated });
});

const deleteBug = asyncHandler(async (req, res) => {
  const bug = await Bug.findOne({ _id: req.params.id, isDeleted: false });
  if (!bug) {
    throw new ApiError(404, 'Bug not found');
  }

  await assertProjectAccess(req.user, bug.project);

  const isAdmin = req.user.role === 'Admin';
  const isReporterWhileOpen =
    bug.reporter.toString() === req.user._id.toString() && bug.status === 'Open';

  if (!isAdmin && !isReporterWhileOpen) {
    throw new ApiError(
      403,
      'Only an Admin, or the original reporter while the bug is still Open, can delete this bug'
    );
  }

  bug.isDeleted = true;
  bug.deletedAt = new Date();
  bug.deletedBy = req.user._id;
  await bug.save();

  await logActivity({
    project: bug.project,
    bug: bug._id,
    actor: req.user._id,
    actionType: 'BUG_DELETED',
    description: `Soft-deleted ${bug.bugKey}: ${bug.title}`,
    metadata: { bugKey: bug.bugKey },
  });

  return sendSuccess(res, 200, 'Bug deleted successfully');
});

module.exports = {
  checkDuplicates,
  createBug,
  getBugs,
  getBugById,
  updateBug,
  updateBugStatus,
  assignBug,
  deleteBug,
};
