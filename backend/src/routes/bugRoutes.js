const express = require('express');
const { body, param } = require('express-validator');
const {
  checkDuplicates,
  createBug,
  getBugs,
  getBugById,
  updateBug,
  updateBugStatus,
  assignBug,
  deleteBug,
} = require('../controllers/bugController');
const { addComment, getBugComments } = require('../controllers/commentController');
const { getBugActivities } = require('../controllers/activityController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const { upload, persistValidatedUpload } = require('../middleware/uploadMiddleware');
const validate = require('../middleware/validateMiddleware');
const { BUG_SEVERITIES, BUG_PRIORITIES, BUG_STATUSES } = require('../models/Bug');

const router = express.Router();

router.use(protect);

router.post(
  '/check-duplicates',
  [
    body('projectId').isMongoId().withMessage('Valid project ID is required'),
    body('title')
      .trim()
      .isLength({ min: 3, max: 180 })
      .withMessage('Title must be at least 3 characters'),
    body('description').optional().isString(),
    body('threshold')
      .optional()
      .isFloat({ min: 0.1, max: 0.9 })
      .withMessage('Threshold must be between 0.1 and 0.9'),
  ],
  validate,
  checkDuplicates
);

router.post(
  '/',
  upload.single('screenshot'),
  [
    body('projectId').isMongoId().withMessage('Valid project ID is required'),
    body('title')
      .trim()
      .isLength({ min: 3, max: 180 })
      .withMessage('Bug title must be 3-180 characters'),
    body('description')
      .trim()
      .isLength({ min: 10, max: 5000 })
      .withMessage('Bug description must be 10-5000 characters'),
    body('severity').optional().isIn(BUG_SEVERITIES).withMessage('Invalid severity level'),
    body('priority').optional().isIn(BUG_PRIORITIES).withMessage('Invalid priority level'),
    body('assigneeId').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid assignee ID'),
    body('environment').optional().trim().isLength({ max: 150 }),
    body('stepsToReproduce')
      .trim()
      .isLength({ min: 3, max: 4000 })
      .withMessage('Steps to reproduce are required (min 3 characters)'),
    body('expectedResult')
      .trim()
      .isLength({ min: 2, max: 2000 })
      .withMessage('Expected result is required'),
    body('actualResult')
      .trim()
      .isLength({ min: 2, max: 2000 })
      .withMessage('Actual result is required'),
    body('browserOs').optional().trim().isLength({ max: 150 }),
  ],
  validate,
  persistValidatedUpload,
  createBug
);

router.get('/', getBugs);

router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Valid bug ID is required')],
  validate,
  getBugById
);

router.put(
  '/:id',
  [
    param('id').isMongoId().withMessage('Valid bug ID is required'),
    body('title').optional().trim().isLength({ min: 3, max: 180 }),
    body('description').optional().trim().isLength({ min: 10, max: 5000 }),
    body('severity').optional().isIn(BUG_SEVERITIES).withMessage('Invalid severity level'),
    body('priority').optional().isIn(BUG_PRIORITIES).withMessage('Invalid priority level'),
    body('environment').optional().trim().isLength({ max: 150 }),
    body('stepsToReproduce').optional().trim().isLength({ min: 3, max: 4000 }),
    body('expectedResult').optional().trim().isLength({ min: 2, max: 2000 }),
    body('actualResult').optional().trim().isLength({ min: 2, max: 2000 }),
    body('browserOs').optional().trim().isLength({ max: 150 }),
  ],
  validate,
  updateBug
);

router.patch(
  '/:id/status',
  [
    param('id').isMongoId().withMessage('Valid bug ID is required'),
    body('status').isIn(BUG_STATUSES).withMessage('Invalid bug status'),
    body('resolutionSummary').optional().trim().isLength({ max: 2000 }),
  ],
  validate,
  updateBugStatus
);

router.patch(
  '/:id/assign',
  authorize('Admin', 'Developer'),
  [
    param('id').isMongoId().withMessage('Valid bug ID is required'),
    body('assigneeId')
      .optional({ nullable: true, values: 'falsy' })
      .isMongoId()
      .withMessage('Invalid assignee ID'),
  ],
  validate,
  assignBug
);

router.delete(
  '/:id',
  [param('id').isMongoId().withMessage('Valid bug ID is required')],
  validate,
  deleteBug
);

router.post(
  '/:id/comments',
  [
    param('id').isMongoId().withMessage('Valid bug ID is required'),
    body('content')
      .trim()
      .isLength({ min: 1, max: 2000 })
      .withMessage('Comment must be 1-2000 characters'),
  ],
  validate,
  addComment
);

router.get(
  '/:id/comments',
  [param('id').isMongoId().withMessage('Valid bug ID is required')],
  validate,
  getBugComments
);

router.get(
  '/:id/activities',
  [param('id').isMongoId().withMessage('Valid bug ID is required')],
  validate,
  getBugActivities
);

module.exports = router;
