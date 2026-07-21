const express = require('express');

const router = express.Router();

const authenticateToken = require('../middleware/authenticateToken');

const Controller = require('../controller/tunggakanPusat');

router.use(authenticateToken);

router.get('/', Controller.getTunggakanPusat);

module.exports = router;
