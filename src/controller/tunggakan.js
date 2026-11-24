const TunggakanModel = require('../models/tunggakan');
const productMapping = require('../helpers/productMapping');
const { generatePdfDetailTagihan } = require('../services/pdfDetailTagihan');

const getTunggakan = async (req, res) => {
  // console.log('PRODUK =', req.query.produk);
  // console.log('QUERY =', req.query);
  try {
    const {
      kdloc = 'ALL',
      keyword = '',
      ao = '',
      produk = [],
      kolek = '',
      hari = '',
      tanggal = ''
    } = req.query;

    let produkArray = [];

    if (produk) {
      try {
        produkArray = JSON.parse(produk);
      } catch (err) {
        produkArray = [];
      }
    }

    // console.log('Produk Array =', produkArray);
    // console.log('<<<<<<<<<<<<<<<<<<<');
    // console.time('QUERY');
    // console.log(req.query);

    const { recordset } = await TunggakanModel.getTunggakan({
      kdloc,
      keyword,
      ao,
      kolek,
      hari,
      tanggal,
      produk: produkArray
    }, req.reportPool, req.reportDate);

    // console.log(recordset[0]);

    // const test = recordset.find((x) => x.nokontrak === '4150100063');

    // console.log(test);
    // const data421 = recordset.find((x) => x.nokontrak === '4210101997');
    // console.log(data421);
    // console.log('<<<<<<<data421>>>>>>>');

    // console.log('Jumlah Data :', recordset.length);

    // console.log(
    //   'Ukuran JSON :',
    //   (Buffer.byteLength(JSON.stringify(recordset)) / 1024 / 1024).toFixed(2),
    //   'MB'
    // );
    // console.log(recordset.length);
    res.json({
      data: recordset
    });

    // console.log('>>>>>>>>>>>>>>>>>>>');
    // console.timeEnd('QUERY');
  } catch (error) {
    console.error('Gagal mengambil daftar tunggakan:', {
      period: req.query.period || 'current',
      kdloc: req.query.kdloc,
      code: error.code,
      number: error.number,
      message: error.message
    });

    if (error.code === 'ETIMEOUT') {
      return res.status(504).json({ message: 'SQL Server tidak selesai memuat daftar tunggakan dalam batas waktu.' });
    }

    res.status(500).json({
      message: 'Gagal mengambil daftar tunggakan. Periksa log backend untuk penyebab SQL Server.'
    });
  }
};

const getProducts = async (req, res) => {
  try {
    const products = Object.keys(productMapping).map((item) => ({
      value: item,
      label: item
    }));

    res.json({
      success: true,
      data: products
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};

const exportDetailTagihan = async (req, res) => {
  try {
    const { nokontrak } = req.params;

    const headerResult = await TunggakanModel.getHeaderTagihan(nokontrak, req.reportPool);
    const detailResult = await TunggakanModel.getDetailTagihan(nokontrak, req.reportPool);
    const serverDateResult = await TunggakanModel.getServerDate(req.reportPool, req.reportDate);

    const serverDate = serverDateResult.recordset[0].serverDate;

    if (headerResult.recordset.length === 0) {
      return res.status(404).json({
        message: 'Data tidak ditemukan'
      });
    }

    const header = headerResult.recordset[0];

    // console.log('HEADER =', header);

    header.angsuranBulanan = Number(header.angsmdl || 0) + Number(header.angsmgn || 0);

    // console.log('ANGSMDL =', header.angsmdl);
    // console.log('ANGSMGN =', header.angsmgn);
    // console.log('ANGSURAN =', header.angsuranBulanan);

    header.angsuranBulanan = Number(header.angsmdl || 0) + Number(header.angsmgn || 0);

    // header.periode = `${bulanIndonesia[serverDate.getMonth()]} ${serverDate.getFullYear()}`;

    header.serverDate = serverDate;

    const detail = detailResult.recordset.map((item) => ({
      ...item,
      sisatagihan:
        Number(item.tagmdl || 0) +
        Number(item.tagmgn || 0) +
        Number(item.tagdnd || 0) -
        Number(item.byrmdl || 0) -
        Number(item.byrmgn || 0) -
        Number(item.byrdnd || 0)
    }));

    // const server = serverDateResult.recordset[0];
    // const translateBulan = {
    //   January: 'Januari',
    //   February: 'Februari',
    //   March: 'Maret',
    //   April: 'April',
    //   May: 'Mei',
    //   June: 'Juni',
    //   July: 'Juli',
    //   August: 'Agustus',
    //   September: 'September',
    //   October: 'Oktober',
    //   November: 'November',
    //   December: 'Desember'
    // };

    if (detail.length > 0) {
      const terakhir = detail[detail.length - 1];

      header.periode = serverDateResult.recordset[0].periode;
      header.serverDate = serverDateResult.recordset[0].serverDate;
      // header.serverDate = server.serverDate;
    } else {
      header.periode = '-';
    }

    generatePdfDetailTagihan({
      res,
      header,
      detail,
      user: req.user?.username || req.user?.userid || 'SYSTEM'
    });

    // console.log(">>>>>>>>>>>>>>");

    // console.log(serverDate);
    // console.log(serverDate.getMonth());
    // console.log(serverDate.getFullYear());
  } catch (error) {
    console.log(error);

    res.status(500).json({
      message: 'Server Error',
      serverMessage: error.message
    });
  }
};

module.exports = {
  getTunggakan,
  getProducts,
  exportDetailTagihan
};
