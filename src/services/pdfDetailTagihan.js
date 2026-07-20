const PDFDocument = require('pdfkit');

const FONT = {
  normal: 'Helvetica',
  bold: 'Helvetica-Bold'
};

const REPORT = {
  pageWidth: 842,
  pageHeight: 595,

  left: 25,
  right: 25,
  top: 20,
  bottom: 20,

  headerHeight: 72,

  tableHeaderHeight: 24,

  rowHeight: 20,

  footerHeight: 55
};

// const { FONT, REPORT } = require('./reportEngine/constants');

const COLUMN = {
  no: 22,
  tanggal: 50, // 52 -> 50
  tagPokok: 60, // 63 -> 60
  tagMargin: 60, // 63 -> 60
  tagDenda: 54, // 58 -> 54
  os: 66,
  byrPokok: 60,
  byrMargin: 60,
  byrDenda: 54,
  sisaTagihan: 72,
  status: 28,
  hari: 32,
  ratio: 34,
  tglPokok: 70,
  tglMargin: 70
};

const formatNumber = (value) => {
  return Number(value || 0).toLocaleString('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
};

const formatPeriode = (periode) => {
  if (!periode) return '-';

  return periode;
};

const formatTanggal = (value) => {
  if (!value) return '-';

  const tgl = String(value);

  if (tgl.length !== 8) return value;

  return `${tgl.substring(6, 8)}-${tgl.substring(4, 6)}-${tgl.substring(0, 4)}`;
};

const formatTanggalLengkap = (value, row) => {
  return `${row.tgl}-${row.bln}-${row.thn}`;
};

const formatDateTime = (value) => {
  if (!value) return '-';

  const date = new Date(value);

  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();

  const hh = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');

  return `${dd}/${mm}/${yyyy} ${hh}:${mi}:${ss}`;
};

// const {
//   formatNumber,
//   formatPeriode,
//   formatTanggal,
//   formatTanggalLengkap,
//   formatDateTime
// } = require('./reportEngine/formatters');

const posisiAwalTable = () => {
  return REPORT.top + REPORT.headerHeight;
};

const posisiFooter = () => {
  return REPORT.pageHeight - REPORT.footerHeight;
};

const batasBody = () => {
  return posisiFooter() - REPORT.rowHeight;
};

const perluHalamanBaru = (y) => {
  return y + REPORT.rowHeight > batasBody();
};

const sisaRuang = (y) => {
  return batasBody() - y;
};

const SPACE = {
  total: REPORT.rowHeight,
  bakiDebet: 45,
  footer: 20
};

const ruangUntukFooter = () => {
  return SPACE.total + SPACE.bakiDebet + SPACE.footer;
};

const ruangUntukTotal = () => {
  return (
    REPORT.rowHeight + // TOTAL
    SPACE.bakiDebet + // BAKI DEBET
    SPACE.footer // Printed By
  );
};

const TABLE_COLUMNS = [
  {
    title: 'No',
    field: null,
    width: COLUMN.no,
    align: 'center',
    formatter: null
  },
  {
    title: 'Tanggal',
    field: 'tgl',
    width: COLUMN.tanggal,
    align: 'center',
    formatter: formatTanggalLengkap
  },
  {
    title: 'Tag Pokok',
    field: 'tagmdl',
    width: COLUMN.tagPokok,
    align: 'right',
    formatter: formatNumber
  },
  {
    title: 'Tag B/M/S',
    field: 'tagmgn',
    width: COLUMN.tagMargin,
    align: 'right',
    formatter: formatNumber
  },
  {
    title: 'Tag Denda',
    field: 'tagdnd',
    width: COLUMN.tagDenda,
    align: 'right',
    formatter: formatNumber
  },
  {
    title: 'Outstanding',
    field: 'os',
    width: COLUMN.os,
    align: 'right',
    formatter: formatNumber
  },
  {
    title: 'Bayar Pokok',
    field: 'byrmdl',
    width: COLUMN.byrPokok,
    align: 'right',
    formatter: formatNumber
  },
  {
    title: 'Bayar B/M/S',
    field: 'byrmgn',
    width: COLUMN.byrMargin,
    align: 'right',
    formatter: formatNumber
  },
  {
    title: 'Bayar Denda',
    field: 'byrdnd',
    width: COLUMN.byrDenda,
    align: 'right',
    formatter: formatNumber
  },
  {
    title: 'Sisa Tagihan',
    field: 'sisatagihan',
    width: 72,
    align: 'right',
    formatter: formatNumber
  },
  {
    title: 'Lunas',
    field: 'stsbyr',
    width: COLUMN.status,
    align: 'center',
    formatter: null
  },
  {
    title: 'Hari',
    field: 'hari',
    width: COLUMN.hari,
    align: 'center',
    formatter: null
  },
  {
    title: 'Ratio',
    field: 'ratiobh',
    width: COLUMN.ratio,
    align: 'right',
    formatter: formatNumber
  },
  {
    title: 'Tgl Byr Pokok',
    field: 'tglbyrmdl',
    width: COLUMN.tglPokok,
    align: 'center',
    formatter: formatTanggal
  },
  {
    title: 'Tgl Byr B/M/S',
    field: 'tglbyrmgn',
    width: COLUMN.tglMargin,
    align: 'center',
    formatter: formatTanggal
  }
];

const garisHorizontal = (doc, y) => {
  doc
    .moveTo(REPORT.left, y)
    .lineTo(REPORT.pageWidth - REPORT.right, y)
    .stroke();
};

const garisVertical = (doc, x, y1, y2) => {
  doc.moveTo(x, y1).lineTo(x, y2).stroke();
};

const kotak = (doc, x, y, w, h) => {
  doc.rect(x, y, w, h).stroke();
};

const cell = (doc, text, x, y, width, align = 'center', bold = false, size = 8) => {
  doc
    .font(bold ? FONT.bold : FONT.normal)
    .fontSize(size)
    .text(String(text ?? ''), x, y + 4, {
      width,
      align
    });
};

// const {
//   kotak,
//   cell,
//   garisHorizontal,
//   garisVertical,
//   drawHeaderTable,
//   drawRow,
//   drawTotalRow,
//   drawBakiDebet
// } = require('./reportEngine/drawings');

const drawHeaderTable = (doc, y) => {
  let x = REPORT.left;

  TABLE_COLUMNS.forEach((item) => {
    kotak(doc, x, y, item.width, REPORT.tableHeaderHeight);

    cell(doc, item.title, x, y + 3, item.width, 'center', true, 7);

    x += item.width;
  });

  return y + REPORT.tableHeaderHeight;
};

const drawRow = (doc, row, nomor, y) => {
  let x = REPORT.left;

  TABLE_COLUMNS.forEach((column) => {
    const value = getCellValue(column, row, nomor);

    kotak(doc, x, y, column.width, REPORT.rowHeight);

    cell(doc, value, x + 2, y + 2, column.width - 4, column.align, false, 7);

    x += column.width;
  });
};

const drawTotalRow = (doc, total, y) => {
  let x = REPORT.left;

  // Merge kolom No + Tanggal
  const mergeWidth = COLUMN.no + COLUMN.tanggal;

  kotak(doc, x, y, mergeWidth, REPORT.rowHeight);

  cell(doc, 'TOTAL', x + 4, y + 2, mergeWidth - 8, 'center', true, 7);

  x += mergeWidth;

  const values = [
    { value: formatNumber(total.tagmdl), width: COLUMN.tagPokok },
    { value: formatNumber(total.tagmgn), width: COLUMN.tagMargin },
    { value: formatNumber(total.tagdnd), width: COLUMN.tagDenda },

    // Outstanding memang kosong seperti IBA
    { value: '', width: COLUMN.os },

    { value: formatNumber(total.byrmdl), width: COLUMN.byrPokok },
    { value: formatNumber(total.byrmgn), width: COLUMN.byrMargin },
    { value: formatNumber(total.byrdnd), width: COLUMN.byrDenda },

    { value: formatNumber(total.sisatagihan), width: COLUMN.sisaTagihan },

    { value: '', width: COLUMN.status },
    { value: '', width: COLUMN.hari },
    { value: '', width: COLUMN.ratio },
    { value: '', width: COLUMN.tglPokok },
    { value: '', width: COLUMN.tglMargin }
  ];

  values.forEach((item) => {
    kotak(doc, x, y, item.width, REPORT.rowHeight);

    cell(doc, item.value, x + 2, y + 2, item.width - 4, 'right', true, 7);

    x += item.width;
  });

  return y + REPORT.rowHeight;
};

const drawBakiDebet = (doc, header, y) => {
  y += 12;

  doc.text('BAKI DEBET POKOK :', REPORT.left, y);
  doc.text(formatNumber(header.osmdlc), 180, y);

  y += 11;

  doc.text('BAKI DEBET MARGIN/BH/SEWA :', REPORT.left, y);
  doc.text(formatNumber(header.osmgnc), 184, y);

  return y;
};

const getCellValue = (column, row, nomor) => {
  if (column.field === null) {
    return nomor;
  }

  const value = row[column.field];

  if (column.formatter) {
    return column.formatter(value, row);
  }

  return value ?? '';
};

const headerLaporan = (doc, header) => {
  doc.font(FONT.bold).fontSize(11).text('KPO SYARIAH HIKMAH BAHARI', REPORT.left, 18);

  doc.font(FONT.bold).fontSize(13).text('DETAIL TAGIHAN', 0, 18, {
    align: 'center'
  });

  doc.font(FONT.normal).fontSize(9).text(`${header.nokontrak} An. ${header.nama}`, REPORT.left, 42);

  doc.text(`OUTSTANDING Kemarin Rp : ${formatNumber(header.osmdlc)}`, REPORT.left, 58);

  doc.text(`Periode Tagihan sd : ${formatPeriode(header.periode)}`, 600, 58);

  garisHorizontal(doc, 80);
};

const footerLaporan = (doc, user, y, serverDate) => {
  doc
    .font(FONT.normal)
    .fontSize(8)
    .text(`Printed By : ${user} ${formatDateTime(serverDate)}`, REPORT.left, y);
};

const headerTable = (doc) => {
  return drawHeaderTable(doc, posisiAwalTable());
};

const bodyTable = (doc, detail, startY, header) => {
  let y = startY;

  detail.forEach((row, index) => {
    const barisTerakhir = index === detail.length - 1;

    // Jika ini baris terakhir dan ruang tidak cukup
    // untuk TOTAL + BAKI DEBET + FOOTER,
    // pindahkan dulu ke halaman berikutnya.
    if (barisTerakhir && sisaRuang(y) < ruangUntukFooter()) {
      doc.addPage();

      headerLaporan(doc, header);

      y = headerTable(doc);
    }

    // Jika bukan baris terakhir tetapi halaman penuh
    if (!barisTerakhir && perluHalamanBaru(y)) {
      doc.addPage();

      headerLaporan(doc, header);

      y = headerTable(doc);
    }

    drawRow(doc, row, index + 1, y);

    y += REPORT.rowHeight;
  });

  return y;
};

const hitungTotal = (detail) => {
  return detail.reduce(
    (total, row) => ({
      tagmdl: total.tagmdl + Number(row.tagmdl || 0),
      tagmgn: total.tagmgn + Number(row.tagmgn || 0),
      tagdnd: total.tagdnd + Number(row.tagdnd || 0),

      byrmdl: total.byrmdl + Number(row.byrmdl || 0),
      byrmgn: total.byrmgn + Number(row.byrmgn || 0),
      byrdnd: total.byrdnd + Number(row.byrdnd || 0),

      sisatagihan: total.sisatagihan + Number(row.sisatagihan || 0)
    }),
    {
      tagmdl: 0,
      tagmgn: 0,
      tagdnd: 0,

      byrmdl: 0,
      byrmgn: 0,
      byrdnd: 0,

      sisatagihan: 0
    }
  );
};

const generatePdfDetailTagihan = ({ res, header, detail, user = 'SYSTEM' }) => {
  const doc = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margin: 0
  });

  res.setHeader('Content-Type', 'application/pdf');

  res.setHeader('Content-Disposition', `inline; filename=DETAIL_TAGIHAN_${header.nokontrak}.pdf`);

  doc.pipe(res);

  // Header halaman pertama
  headerLaporan(doc, header);

  // Header tabel
  const startY = headerTable(doc);

  // Isi tabel
  const lastY = bodyTable(doc, detail, startY, header);

  // Hitung total
  const total = hitungTotal(detail);

  let totalY = lastY;

  // Jika TOTAL + Footer tidak muat,
  // pindahkan ke halaman baru
  if (sisaRuang(totalY) < ruangUntukTotal()) {
    doc.addPage();

    headerLaporan(doc, header);

    totalY = headerTable(doc);
  }

  // TOTAL
  drawTotalRow(doc, total, totalY);

  // Baki Debet
  const footerY = drawBakiDebet(doc, header, totalY + REPORT.rowHeight + 8);

  // Printed By
  footerLaporan(doc, user, footerY + 12, header.serverDate);

  doc.end();
};

module.exports = {
  generatePdfDetailTagihan
};
