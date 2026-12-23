const reportDatabase = require('../middleware/reportDatabase');
const express = require('express');
const CustomerController = require('../controller/customers');
const router = express.Router();
const authenticateToken =require('../middleware/authenticateToken')

// const cors = require('cors')
// router.use(cors());
router.use(authenticateToken); // untuk mengaktifkan semua authenticateToken
router.get('/pelunasan', CustomerController.getPelunasan);

//GET - OS Pembiayaan
router.use(reportDatabase);

router.get('/os', CustomerController.ViewOs);
//Read - POST
router.post('/', CustomerController.searchCostomers);

// READ - GET
router.get('/', CustomerController.getAllCustomers);

//GET - OS Pembiayaan Percabang
router.get('/os/:kdlocId', CustomerController.ViewOsByKdloc);

//GET - Tunggakan Harian
router.get('/arrears', CustomerController.getAllArrears);

//GET - Tunggakan Harian
router.get('/realisasi', CustomerController.getAllRealisasi);

module.exports = router;
