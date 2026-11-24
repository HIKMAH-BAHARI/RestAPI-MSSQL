const { ConnectionPool } = require('mssql');
const currentPool = require('../config/databases');
const authenticateToken = require('./authenticateToken');

let previousMonthPool;
const jakartaCalendar = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Jakarta',
  month: '2-digit',
  year: 'numeric',
});

module.exports = (req, res, next) => {
  const { period = 'current' } = req.query;
  if (period === 'current') return next();
  if (period !== 'previous-month') {
    return res.status(400).json({ message: 'Periode data tidak valid.' });
  }

  if (req.user) return selectSnapshot(req, res, next);
  return authenticateToken(req, res, () => selectSnapshot(req, res, next));
};

async function selectSnapshot(req, res, next) {
  const database = process.env.DB_NAME_TEMP?.trim();
  if (!database || database.toUpperCase() === 'XXX') {
    return res.status(503).json({ message: 'DB_NAME_TEMP belum dikonfigurasi di backend.' });
  }

  try {
    previousMonthPool ??= new ConnectionPool({ ...currentPool.config, database });
    req.reportPool = await previousMonthPool.connect();
    const [month, year] = jakartaCalendar.format(new Date()).split('/');
    req.reportDate = new Date(Date.UTC(Number(year), Number(month) - 1, 0));
  } catch (error) {
    console.error('Koneksi database bulan lalu gagal:', error.message);
    return res.status(503).json({ message: 'Database bulan lalu tidak dapat diakses.' });
  }
  next();
}
