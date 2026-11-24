const reportDatabase = require('../middleware/reportDatabase');
const express = require('express');
const BlastController = require('../controller/blasts');
const router = express.Router();

router.use(reportDatabase);

router.get('/birthdays', BlastController.getBirthdays);

module.exports = router;
