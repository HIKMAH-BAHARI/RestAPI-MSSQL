const express = require('express');
const DashboardController = require('../controller/dashboard');
const authenticateToken = require('../middleware/authenticateToken');

const router = express.Router();

// router.use(authenticateToken);

router.get('/summary', DashboardController.summary);

module.exports = router;
