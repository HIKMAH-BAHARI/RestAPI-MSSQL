const CustomerModel = require('../models/customers');

const getAllCustomers = async (req, res) => {
  try {
    const { recordset } = await CustomerModel.getAllCustomers(req.reportPool);

    res.json({
      data: recordset,
    });
  } catch (error) {
    res.status(500).json({
      message: 'Server Error',
      serverMessage: error,
    });
  }
};

const ViewOs = async (req, res) => {
  try {
    const { recordset } = await CustomerModel.ViewOs(req.reportPool);

    res.json({
      data: recordset,
    });
  } catch (error) {
    res.status(500).json({
      message: 'Server Error',
      serverMessage: error,
    });
  }
};

const ViewOsByKdloc = async (req, res) => {
  try {
    const kdlocId = req.params.kdlocId;
    const kdloc = await CustomerModel.ViewOsByKdloc(kdlocId, req.reportPool);
    
    res.json({
      message: 'GET kdloc success',
      data: kdloc
    });
  } catch (error) {
    res.status(500).json({
      message: 'Server Error',
      serverMessage: error.message,
    })
  }

}

const searchCostomers = async (req, res) => {
  const { body } = req;

  try {
    const customer = await CustomerModel.searchCostomers(body, req.reportPool);
    res.status(201).json({
      message: 'Pencarian data sukses',
      data: customer,
    });
  } catch (error) {
    res.status(500).json({
      message: 'Server Error',
      serverMessage: error,
    });
  }
};

const getAllArrears = async (req, res) => {
  try {
    const dateId = req.query.tanggal;
    const date = await CustomerModel.getAllArrears(dateId, req.reportPool);
    
    
    if (!date === 0) {
      return res.status(404).json({
        message: 'Tanggal tidak valid',
      });
    }

    res.json({
      message: 'GET data success',
      data: date,
    });
  } catch (error){
    console.error(error);
    res.status(500).json({
      message: 'Server Error',
      serverMessage: error.message,
    });
  }
}

const getAllRealisasi = async (req, res) => {
  try {
    const dateStart = req.query.datestart;
    const dateEnd = req.query.dateend;
    const dated = await CustomerModel.getAllRealisasi(dateStart, dateEnd, req.reportPool);
    
    if (!dateStart || !dateEnd ) {
      return res.status(404).json({
        message: 'Tanggal tidak valid',
      });
    }

    res.json({
      message: 'GET data success',
      data: dated,
    });
  } catch (error){
    console.error(error);
    res.status(500).json({
      message: 'Server Error',
      serverMessage: error.message,
    });
  }
}

const isReportDate = (value) => {
  if (typeof value !== 'string' || !/^[1-9]\d{7}$/.test(value)) return false;
  const iso = `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6)}`;
  const date = new Date(iso);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso);
};

const getPelunasan = async (req, res) => {
  const { datestart, dateend } = req.query;
  if (!isReportDate(datestart) || !isReportDate(dateend) || datestart > dateend) {
    return res.status(400).json({ message: 'Rentang tanggal pelunasan tidak valid.' });
  }

  try {
    const { rows, days, missingDates, complete } = await CustomerModel.getPelunasan(datestart, dateend);
    return res.json({ data: rows, days, missingDates, complete });
  } catch (error) {
    console.error('Gagal mengambil daftar pelunasan:', error.message);
    return res.status(500).json({ message: 'Gagal mengambil daftar pelunasan.' });
  }
};

module.exports = {
  getAllCustomers,
  searchCostomers,
  ViewOs,
  getAllArrears,
  ViewOsByKdloc,
  getAllRealisasi,
  getPelunasan,
};
