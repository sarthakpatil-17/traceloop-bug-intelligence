const { User, USER_ROLES } = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');

const getUsers = asyncHandler(async (req, res) => {
  const { role, search } = req.query;
  const filter = { isActive: true };

  if (role && USER_ROLES.includes(role)) {
    filter.role = role;
  }

  if (search && search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { email: regex }, { jobTitle: regex }];
  }

  const users = await User.find(filter).sort({ name: 1 }).lean();

  return sendSuccess(res, 200, 'Team members retrieved successfully', { users });
});

const updateUserRole = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { role } = req.body;

  const targetUser = await User.findById(id);
  if (!targetUser) {
    throw new ApiError(404, 'User not found');
  }

  if (targetUser.role === 'Admin' && role !== 'Admin') {
    const adminCount = await User.countDocuments({ role: 'Admin', isActive: true });
    if (adminCount <= 1) {
      throw new ApiError(400, 'Cannot demote the last remaining Admin account');
    }
  }

  targetUser.role = role;
  await targetUser.save();

  return sendSuccess(res, 200, 'User role updated successfully', { user: targetUser });
});

module.exports = { getUsers, updateUserRole };
