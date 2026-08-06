const express = require('express');

const router = express.Router();

const authenticateToken = require('../middleware/authenticateToken');

const Controller = require('../controller/tunggakan');

// router.use(authenticateToken)

router.get('/', Controller.getTunggakan);
router.get('/products', Controller.getProducts);
router.get('/detailtagihan/:nokontrak', Controller.exportDetailTagihan);

module.exports = router;
