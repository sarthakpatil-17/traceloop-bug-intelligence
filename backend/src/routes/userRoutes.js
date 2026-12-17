const express = require('express');
const { body, param } = require('express-validator');
const { getUsers, updateUserRole } = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const validate = require('../middleware/validateMiddleware');
const { USER_ROLES } = require('../models/User');

const router = express.Router();

router.use(protect);

router.get('/', getUsers);

router.patch(
  '/:id/role',
  authorize('Admin'),
  [
    param('id').isMongoId().withMessage('Valid user ID is required'),
    body('role').isIn(USER_ROLES).withMessage('Role must be Admin, Developer, or Tester'),
  ],
  validate,
  updateUserRole
);

module.exports = router;
