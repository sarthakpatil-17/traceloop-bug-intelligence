const mongoose = require('mongoose');
const { Project } = require('../models/Project');
const { Bug } = require('../models/Bug');
const { User } = require('../models/User');
const { Activity } = require('../models/Activity');
const Comment = require('../models/Comment');
const Counter = require('../models/Counter');
const { getAccessibleProjectIds, assertProjectAccess } = require('../middleware/roleMiddleware');
const { logActivity } = require('../services/activityService');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');

const createProject = asyncHandler(async (req, res) => {
  const { name, description, key, status, memberIds = [] } = req.body;
  const normalizedKey = key.trim().toUpperCase();

  const existing = await Project.findOne({ key: normalizedKey });
  if (existing) {
    throw new ApiError(409, `Project key "${normalizedKey}" is already in use`);
  }

  const uniqueMemberIds = new Set(memberIds.map((id) => id.toString()));
  uniqueMemberIds.add(req.user._id.toString());

  const validUsers = await User.find({
    _id: { $in: Array.from(uniqueMemberIds) },
    isActive: true,
  }).select('_id');

  if (validUsers.length !== uniqueMemberIds.size) {
    throw new ApiError(400, 'One or more specified team members do not exist or are inactive');
  }

  const project = await Project.create({
    name,
    description,
    key: normalizedKey,
    status: status || 'Active',
    owner: req.user._id,
    members: validUsers.map((u) => ({ user: u._id })),
  });

  await logActivity({
    project: project._id,
    actor: req.user._id,
    actionType: 'PROJECT_CREATED',
    description: `Created project ${project.name} (${project.key})`,
    metadata: { key: project.key },
  });

  const populated = await Project.findById(project._id)
    .populate('owner', 'name email role jobTitle')
    .populate('members.user', 'name email role jobTitle');

  return sendSuccess(res, 201, 'Project created successfully', { project: populated });
});

const getProjects = asyncHandler(async (req, res) => {
  const { search, status, page = 1, limit = 20 } = req.query;
  const accessibleIds = await getAccessibleProjectIds(req.user);

  const filter = {};
  if (accessibleIds !== null) {
    filter._id = { $in: accessibleIds };
  }
  if (status) {
    filter.status = status;
  }
  if (search && search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { key: regex }, { description: regex }];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(50, Math.max(1, Number(limit) || 20));
  const skip = (pageNum - 1) * limitNum;

  const [projects, total] = await Promise.all([
    Project.find(filter)
      .populate('owner', 'name email role')
      .populate('members.user', 'name email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Project.countDocuments(filter),
  ]);

  const projectIds = projects.map((p) => p._id);
  const bugStats = await Bug.aggregate([
    { $match: { project: { $in: projectIds }, isDeleted: false } },
    {
      $group: {
        _id: '$project',
        totalBugs: { $sum: 1 },
        openBugs: {
          $sum: {
            $cond: [{ $in: ['$status', ['Open', 'In Progress', 'In Review', 'Reopened']] }, 1, 0],
          },
        },
        resolvedBugs: {
          $sum: {
            $cond: [{ $in: ['$status', ['Resolved', 'Closed']] }, 1, 0],
          },
        },
      },
    },
  ]);

  const statsMap = new Map(bugStats.map((s) => [s._id.toString(), s]));
  const enrichedProjects = projects.map((p) => {
    const stats = statsMap.get(p._id.toString()) || {
      totalBugs: 0,
      openBugs: 0,
      resolvedBugs: 0,
    };
    return {
      ...p,
      bugStats: {
        totalBugs: stats.totalBugs,
        openBugs: stats.openBugs,
        resolvedBugs: stats.resolvedBugs,
      },
    };
  });

  return sendSuccess(res, 200, 'Projects retrieved successfully', {
    projects: enrichedProjects,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum) || 1,
    },
  });
});

const getProjectById = asyncHandler(async (req, res) => {
  await assertProjectAccess(req.user, req.params.id);

  const project = await Project.findById(req.params.id)
    .populate('owner', 'name email role jobTitle')
    .populate('members.user', 'name email role jobTitle')
    .lean();

  const [bugCounts] = await Bug.aggregate([
    {
      $match: {
        project: new mongoose.Types.ObjectId(req.params.id),
        isDeleted: false,
      },
    },
    {
      $group: {
        _id: null,
        totalBugs: { $sum: 1 },
        openBugs: {
          $sum: {
            $cond: [{ $in: ['$status', ['Open', 'In Progress', 'In Review', 'Reopened']] }, 1, 0],
          },
        },
        criticalBugs: {
          $sum: { $cond: [{ $eq: ['$severity', 'Critical'] }, 1, 0] },
        },
        resolvedBugs: {
          $sum: { $cond: [{ $in: ['$status', ['Resolved', 'Closed']] }, 1, 0] },
        },
      },
    },
  ]);

  return sendSuccess(res, 200, 'Project retrieved successfully', {
    project: {
      ...project,
      bugStats: bugCounts || { totalBugs: 0, openBugs: 0, criticalBugs: 0, resolvedBugs: 0 },
    },
  });
});

const updateProject = asyncHandler(async (req, res) => {
  const project = await assertProjectAccess(req.user, req.params.id);
  const { name, description, status } = req.body;

  if (name !== undefined) project.name = name;
  if (description !== undefined) project.description = description;
  if (status !== undefined) project.status = status;

  await project.save();

  const populated = await Project.findById(project._id)
    .populate('owner', 'name email role jobTitle')
    .populate('members.user', 'name email role jobTitle');

  return sendSuccess(res, 200, 'Project updated successfully', { project: populated });
});

const deleteProject = asyncHandler(async (req, res) => {
  const project = await assertProjectAccess(req.user, req.params.id);

  // Guard against accidental deletion when active bugs exist
  const activeBugCount = await Bug.countDocuments({
    project: project._id,
    isDeleted: false,
    status: { $ne: 'Closed' },
  });

  if (activeBugCount > 0) {
    throw new ApiError(
      409,
      `Cannot delete project while it has ${activeBugCount} active bug(s). Close or resolve active bugs first, or archive the project instead.`
    );
  }

  const projectBugs = await Bug.find({ project: project._id }).select('_id').lean();
  const bugIds = projectBugs.map((b) => b._id);

  await Promise.all([
    Comment.deleteMany({ bug: { $in: bugIds } }),
    Activity.deleteMany({ project: project._id }),
    Bug.deleteMany({ project: project._id }),
    Counter.deleteOne({ _id: `bug_${project._id}` }),
    Project.deleteOne({ _id: project._id }),
  ]);

  return sendSuccess(res, 200, 'Project deleted successfully');
});

const addProjectMember = asyncHandler(async (req, res) => {
  const project = await assertProjectAccess(req.user, req.params.id);
  const { userId } = req.body;

  const userToAdd = await User.findOne({ _id: userId, isActive: true });
  if (!userToAdd) {
    throw new ApiError(404, 'User not found or inactive');
  }

  if (project.hasMember(userToAdd._id)) {
    throw new ApiError(409, 'User is already a member of this project');
  }

  project.members.push({ user: userToAdd._id });
  await project.save();

  await logActivity({
    project: project._id,
    actor: req.user._id,
    actionType: 'MEMBER_ADDED',
    description: `Added ${userToAdd.name} (${userToAdd.role}) to project ${project.key}`,
    metadata: { memberId: userToAdd._id.toString(), memberEmail: userToAdd.email },
  });

  const populated = await Project.findById(project._id)
    .populate('owner', 'name email role jobTitle')
    .populate('members.user', 'name email role jobTitle');

  return sendSuccess(res, 200, 'Member added to project', { project: populated });
});

const removeProjectMember = asyncHandler(async (req, res) => {
  const project = await assertProjectAccess(req.user, req.params.id);
  const { userId } = req.params;

  if (project.owner.toString() === userId) {
    throw new ApiError(400, 'Project owner cannot be removed from the project');
  }

  const beforeCount = project.members.length;
  project.members = project.members.filter((m) => m.user.toString() !== userId);

  if (project.members.length === beforeCount) {
    throw new ApiError(404, 'User is not a member of this project');
  }

  await project.save();

  await logActivity({
    project: project._id,
    actor: req.user._id,
    actionType: 'MEMBER_REMOVED',
    description: `Removed member from project ${project.key}`,
    metadata: { memberId: userId },
  });

  const populated = await Project.findById(project._id)
    .populate('owner', 'name email role jobTitle')
    .populate('members.user', 'name email role jobTitle');

  return sendSuccess(res, 200, 'Member removed from project', { project: populated });
});

module.exports = {
  createProject,
  getProjects,
  getProjectById,
  updateProject,
  deleteProject,
  addProjectMember,
  removeProjectMember,
};
