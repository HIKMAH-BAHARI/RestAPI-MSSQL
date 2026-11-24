const reportDatabase = require('../middleware/reportDatabase');
const express = require('express');

const CollController = require('../controller/colls');
const authenticateToken = require('../middleware/authenticateToken');

const router = express.Router();

router.use(authenticateToken);

//Read - GET Nasabah Coll 2
router.use(reportDatabase);

router.get('/', CollController.getAllColl);

//Read - GET OS Total Coll
router.get('/os', CollController.getOsColl);

//Read - GET NPF
router.get('/npf', CollController.getNpf);

//Read - GET NPF by kdlocation
router.get('/kdloc', CollController.getNpfLoc);

module.exports = router;
