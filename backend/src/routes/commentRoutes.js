const express = require('express');
const { body, param } = require('express-validator');
const { updateComment, deleteComment } = require('../controllers/commentController');
const { protect } = require('../middleware/authMiddleware');
const validate = require('../middleware/validateMiddleware');

const router = express.Router();

router.use(protect);

router.put(
  '/:id',
  [
    param('id').isMongoId().withMessage('Valid comment ID is required'),
    body('content')
      .trim()
      .isLength({ min: 1, max: 2000 })
      .withMessage('Comment must be 1-2000 characters'),
  ],
  validate,
  updateComment
);

router.delete(
  '/:id',
  [param('id').isMongoId().withMessage('Valid comment ID is required')],
  validate,
  deleteComment
);

module.exports = router;
