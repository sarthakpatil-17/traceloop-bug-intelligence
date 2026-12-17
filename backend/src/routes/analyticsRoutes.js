const express = require('express');
const { dashboard, bugs, projects } = require('../controllers/analyticsController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/dashboard', dashboard);
router.get('/bugs', bugs);
router.get('/projects', projects);

module.exports = router;
