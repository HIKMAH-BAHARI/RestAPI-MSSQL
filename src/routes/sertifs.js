const reportDatabase = require('../middleware/reportDatabase');
const express = require('express');
const SertifController =  require('../controller/sertifs');
const authenticateToken = require('../middleware/authenticateToken');
const router = express.Router();
const cors = require('cors');

router.use(authenticateToken);

router.use(reportDatabase);

router.post('/', SertifController.searchSertifs);


module.exports =  router;