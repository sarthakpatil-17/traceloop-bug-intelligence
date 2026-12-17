const mongoose = require('mongoose');
const { Project } = require('../models/Project');
const ApiError = require('../utils/ApiError');

/**
 * Enforces role-based authorization after `protect` middleware.
 */
const authorize = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required'));
  }
  if (!allowedRoles.includes(req.user.role)) {
    return next(
      new ApiError(403, `Access denied. Required role: ${allowedRoles.join(' or ')}`)
    );
  }
  return next();
};

/**
 * Returns null for Admins (full visibility), or an array of accessible Project ObjectIds
 * where the user is either owner or listed in members.
 */
const getAccessibleProjectIds = async (user) => {
  if (user.role === 'Admin') {
    return null;
  }

  const projects = await Project.find({
    $or: [{ owner: user._id }, { 'members.user': user._id }],
  })
    .select('_id')
    .lean();

  return projects.map((p) => p._id);
};

/**
 * Loads a project and verifies that the authenticated user has access to it.
 */
const assertProjectAccess = async (user, projectId) => {
  if (!mongoose.Types.ObjectId.isValid(projectId)) {
    throw new ApiError(400, 'Invalid project ID');
  }

  const project = await Project.findById(projectId);
  if (!project) {
    throw new ApiError(404, 'Project not found');
  }

  if (user.role !== 'Admin' && !project.hasMember(user._id)) {
    throw new ApiError(403, 'You do not have access to this project');
  }

  return project;
};

module.exports = {
  authorize,
  getAccessibleProjectIds,
  assertProjectAccess,
};
