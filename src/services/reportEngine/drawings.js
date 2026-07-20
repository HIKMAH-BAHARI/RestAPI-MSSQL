const { REPORT } = require('./constants');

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

const garisHorizontal = (doc, y) => {
  doc
    .moveTo(REPORT.left, y)
    .lineTo(REPORT.pageWidth - REPORT.right, y)
    .stroke();
};

const garisVertical = (doc, x, y1, y2) => {
  doc.moveTo(x, y1).lineTo(x, y2).stroke();
};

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

module.exports = {
  kotak,
  cell,
  garisHorizontal,
  garisVertical,
  drawHeaderTable,
  drawRow,
  drawTotalRow,
  drawBakiDebet
};
