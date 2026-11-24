const reportDatabase = require('../middleware/reportDatabase');
const express = require('express');
const RbbController = require('../controller/rbbs');
const router = express.Router();
const authenticateToken =require('../middleware/authenticateToken')

router.use(authenticateToken);

router.use(reportDatabase);

router.get('/', RbbController.getAllRbb);

module.exports = router;