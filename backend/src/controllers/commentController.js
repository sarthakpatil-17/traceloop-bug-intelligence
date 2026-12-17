const Comment = require('../models/Comment');
const { Bug } = require('../models/Bug');
const { assertProjectAccess } = require('../middleware/roleMiddleware');
const { logActivity } = require('../services/activityService');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');

const addComment = asyncHandler(async (req, res) => {
  const { id: bugId } = req.params;
  const { content } = req.body;

  const bug = await Bug.findOne({ _id: bugId, isDeleted: false });
  if (!bug) {
    throw new ApiError(404, 'Bug not found');
  }

  await assertProjectAccess(req.user, bug.project);

  const comment = await Comment.create({
    bug: bug._id,
    author: req.user._id,
    content,
  });

  await logActivity({
    project: bug.project,
    bug: bug._id,
    actor: req.user._id,
    actionType: 'COMMENT_ADDED',
    description: `${req.user.name} commented on ${bug.bugKey}`,
    metadata: { commentId: comment._id.toString() },
  });

  const populated = await Comment.findById(comment._id).populate('author', 'name email role');
  return sendSuccess(res, 201, 'Comment added successfully', { comment: populated });
});

const getBugComments = asyncHandler(async (req, res) => {
  const { id: bugId } = req.params;

  const bug = await Bug.findOne({ _id: bugId, isDeleted: false });
  if (!bug) {
    throw new ApiError(404, 'Bug not found');
  }

  await assertProjectAccess(req.user, bug.project);

  const comments = await Comment.find({ bug: bug._id })
    .populate('author', 'name email role')
    .sort({ createdAt: 1 })
    .lean();

  return sendSuccess(res, 200, 'Comments retrieved successfully', { comments });
});

const updateComment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { content } = req.body;

  const comment = await Comment.findById(id);
  if (!comment) {
    throw new ApiError(404, 'Comment not found');
  }

  const bug = await Bug.findOne({ _id: comment.bug, isDeleted: false });
  if (!bug) {
    throw new ApiError(404, 'Associated bug not found');
  }

  await assertProjectAccess(req.user, bug.project);

  if (comment.author.toString() !== req.user._id.toString()) {
    throw new ApiError(403, 'You can only edit your own comments');
  }

  comment.content = content;
  comment.isEdited = true;
  await comment.save();

  const populated = await Comment.findById(comment._id).populate('author', 'name email role');
  return sendSuccess(res, 200, 'Comment updated successfully', { comment: populated });
});

const deleteComment = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const comment = await Comment.findById(id);
  if (!comment) {
    throw new ApiError(404, 'Comment not found');
  }

  const bug = await Bug.findOne({ _id: comment.bug, isDeleted: false });
  if (!bug) {
    throw new ApiError(404, 'Associated bug not found');
  }

  await assertProjectAccess(req.user, bug.project);

  const isAuthor = comment.author.toString() === req.user._id.toString();
  const isAdmin = req.user.role === 'Admin';
  if (!isAuthor && !isAdmin) {
    throw new ApiError(403, 'Only the comment author or an Admin can delete this comment');
  }

  await Comment.deleteOne({ _id: comment._id });
  return sendSuccess(res, 200, 'Comment deleted successfully');
});

module.exports = {
  addComment,
  getBugComments,
  updateComment,
  deleteComment,
};
