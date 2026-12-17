const express = require('express');
const { body, param } = require('express-validator');
const {
  createProject,
  getProjects,
  getProjectById,
  updateProject,
  deleteProject,
  addProjectMember,
  removeProjectMember,
} = require('../controllers/projectController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const validate = require('../middleware/validateMiddleware');
const { PROJECT_STATUSES } = require('../models/Project');

const router = express.Router();

router.use(protect);

router.post(
  '/',
  authorize('Admin'),
  [
    body('name')
      .trim()
      .isLength({ min: 2, max: 100 })
      .withMessage('Project name must be 2-100 characters'),
    body('description')
      .trim()
      .isLength({ min: 5, max: 1000 })
      .withMessage('Project description must be 5-1000 characters'),
    body('key')
      .trim()
      .toUpperCase()
      .matches(/^[A-Z][A-Z0-9]{1,7}$/)
      .withMessage('Project key must be 2-8 uppercase alphanumeric characters starting with a letter'),
    body('status')
      .optional()
      .isIn(PROJECT_STATUSES)
      .withMessage('Status must be Active, On Hold, or Archived'),
    body('memberIds').optional().isArray().withMessage('memberIds must be an array'),
    body('memberIds.*').optional().isMongoId().withMessage('Invalid member user ID'),
  ],
  validate,
  createProject
);

router.get('/', getProjects);

router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Valid project ID is required')],
  validate,
  getProjectById
);

router.put(
  '/:id',
  authorize('Admin'),
  [
    param('id').isMongoId().withMessage('Valid project ID is required'),
    body('name')
      .optional()
      .trim()
      .isLength({ min: 2, max: 100 })
      .withMessage('Project name must be 2-100 characters'),
    body('description')
      .optional()
      .trim()
      .isLength({ min: 5, max: 1000 })
      .withMessage('Project description must be 5-1000 characters'),
    body('status')
      .optional()
      .isIn(PROJECT_STATUSES)
      .withMessage('Status must be Active, On Hold, or Archived'),
  ],
  validate,
  updateProject
);

router.delete(
  '/:id',
  authorize('Admin'),
  [param('id').isMongoId().withMessage('Valid project ID is required')],
  validate,
  deleteProject
);

router.post(
  '/:id/members',
  authorize('Admin'),
  [
    param('id').isMongoId().withMessage('Valid project ID is required'),
    body('userId').isMongoId().withMessage('Valid user ID is required'),
  ],
  validate,
  addProjectMember
);

router.delete(
  '/:id/members/:userId',
  authorize('Admin'),
  [
    param('id').isMongoId().withMessage('Valid project ID is required'),
    param('userId').isMongoId().withMessage('Valid user ID is required'),
  ],
  validate,
  removeProjectMember
);

module.exports = router;
