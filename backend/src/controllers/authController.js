const jwt = require('jsonwebtoken');
const { env } = require('../config/env');
const { User } = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');

const PUBLIC_REGISTER_ROLES = ['Tester', 'Developer'];

const getCookieOptions = () => ({
  httpOnly: true,
  secure: env.isProduction,
  sameSite: env.isProduction ? 'none' : 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: '/',
});

const signToken = (user) =>
  jwt.sign({ sub: user._id.toString(), role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });

const attachAuthCookie = (res, user) => {
  const token = signToken(user);
  res.cookie(env.cookieName, token, getCookieOptions());
};

const register = asyncHandler(async (req, res) => {
  const { name, email, password, role, jobTitle } = req.body;

  if (role && !PUBLIC_REGISTER_ROLES.includes(role)) {
    throw new ApiError(
      400,
      'Public registration only permits Tester or Developer roles. Admin accounts must be provisioned by an administrator.'
    );
  }

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists');
  }

  const user = await User.create({
    name,
    email,
    password,
    role: role || 'Tester',
    jobTitle: jobTitle || '',
  });

  attachAuthCookie(res, user);

  return sendSuccess(res, 201, 'Account registered successfully', { user });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  if (!user || !user.isActive) {
    throw new ApiError(401, 'Invalid email or password');
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid email or password');
  }

  attachAuthCookie(res, user);

  const safeUser = user.toJSON();
  return sendSuccess(res, 200, 'Signed in successfully', { user: safeUser });
});

const logout = asyncHandler(async (_req, res) => {
  res.clearCookie(env.cookieName, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: env.isProduction ? 'none' : 'lax',
    path: '/',
  });

  return sendSuccess(res, 200, 'Signed out successfully');
});

const getMe = asyncHandler(async (req, res) => {
  return sendSuccess(res, 200, 'Profile retrieved successfully', { user: req.user });
});

const updateMe = asyncHandler(async (req, res) => {
  const { name, jobTitle } = req.body;

  if (name !== undefined) req.user.name = name;
  if (jobTitle !== undefined) req.user.jobTitle = jobTitle;

  await req.user.save();

  return sendSuccess(res, 200, 'Profile updated successfully', { user: req.user });
});

const updatePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user._id).select('+password');
  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    throw new ApiError(401, 'Current password is incorrect');
  }

  user.password = newPassword;
  await user.save();

  attachAuthCookie(res, user);
  return sendSuccess(res, 200, 'Password updated successfully');
});

module.exports = {
  register,
  login,
  logout,
  getMe,
  updateMe,
  updatePassword,
};
