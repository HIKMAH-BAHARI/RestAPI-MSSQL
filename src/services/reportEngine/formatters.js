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

module.exports = {
  formatNumber,
  formatPeriode,
  formatTanggal,
  formatTanggalLengkap,
  formatDateTime
};
