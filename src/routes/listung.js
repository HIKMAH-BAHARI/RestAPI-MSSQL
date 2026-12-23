const express = require('express');
const multer = require('multer');
const fs = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const storage = require('../models/listungStorage');
const { getSnapshots, saveSnapshot, saveReport, saveSettlements, getSettlements, getListungReportPath, getUploadDirectory } = storage;
const authenticateToken = require('../middleware/authenticateToken');
const { requireAdmin } = require('../middleware/adminAccess');
const reportDatabase = require('../middleware/reportDatabase');
const { getSources } = require('../models/listungSources');
const { validDate, validateSnapshot, validateSettlements } = require('../models/listungValidation');

const router = express.Router();
router.use(authenticateToken);
const upload = multer({
  storage: multer.diskStorage({
    destination(req, file, callback) {
      getUploadDirectory().then(directory => callback(null, directory), callback);
    },
    filename(req, file, callback) {
      callback(null, randomUUID() + '.tmp');
    }
  }),
  limits: { fileSize: 40 * 1024 * 1024, fieldSize: 5 * 1024 * 1024, files: 1, fields: 8 }
});

router.get('/', async (req, res) => {
  const { month } = req.query;
  if (typeof month !== 'string' || !validDate(month + '-01')) {
    return res.status(400).json({ message: 'Bulan laporan tidak valid.' });
  }

  try {
    res.json({ data: await getSnapshots(month), storage: storage.mode });
  } catch (error) {
    console.error('Gagal membaca LISTUNG:', error.message);
    res.status(500).json({ message: 'Gagal membaca file riwayat LISTUNG.' });
  }
});

router.get('/sources', reportDatabase, async (req, res) => {
  const { dateStart, dateEnd } = req.query;
  if (!validDate(dateStart) || !validDate(dateEnd) || dateStart > dateEnd ||
      dateStart.slice(0, 7) !== dateEnd.slice(0, 7)) {
    return res.status(400).json({ message: 'Rentang tanggal sumber tidak valid.' });
  }
  try {
    const data = await getSources(dateStart.replace(/-/g, ''), dateEnd.replace(/-/g, ''), req.reportPool);
    return res.json({ data });
  } catch (error) {
    console.error('Gagal membaca sumber monitoring:', error.message);
    return res.status(500).json({ message: 'Gagal membaca sumber monitoring.' });
  }
});

router.get('/settlements', async (req, res) => {
  const { month } = req.query;
  if (typeof month !== 'string' || !validDate(month + '-01')) {
    return res.status(400).json({ message: 'Bulan laporan tidak valid.' });
  }
  const end = new Date(month + '-01T00:00:00Z');
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  try {
    const data = await getSettlements(month + '-01', end.toISOString().slice(0, 10));
    return res.json({ data: data.days });
  } catch (error) {
    console.error('Gagal membaca unggahan pelunasan:', error.message);
    return res.status(500).json({ message: 'Gagal membaca riwayat pelunasan.' });
  }
});

router.post('/settlements', requireAdmin, async (req, res) => {
  const { date, rows, mode = 'daily' } = req.body || {};
  const invalid = validateSettlements(date, rows, mode);
  if (invalid) return res.status(400).json({ message: invalid });
  try {
    await saveSettlements(date, rows, mode);
    return res.json({ message: 'Pelunasan harian berhasil disimpan.' });
  } catch (error) {
    console.error('Gagal menyimpan pelunasan:', error.message);
    return res.status(500).json({ message: 'Gagal menyimpan pelunasan harian.' });
  }
});

router.get('/report', async (req, res) => {
  const { date, kind } = req.query;
  if (!validDate(date) || !['target', 'daily'].includes(kind)) {
    return res.status(400).json({ message: 'Tanggal atau jenis LISTUNG tidak valid.' });
  }
  if (storage.mode === 'mysql') {
    try {
      return await storage.sendListungReport(req, res, date, kind);
    } catch (error) {
      console.error('Gagal membaca Excel LISTUNG MySQL:', error.message);
      if (!res.headersSent && !res.destroyed) return res.status(500).type('json').json({ message: 'Gagal membaca file Excel LISTUNG.' });
      if (!res.destroyed) res.destroy();
      return;
    }
  }
  res.type('application/octet-stream').sendFile(getListungReportPath(date, kind), {
    headers: { 'Cache-Control': 'private, max-age=0, must-revalidate' }
  }, error => {
    if (!error || res.headersSent || error.code === 'ECONNABORTED') return;
    res.type('application/json');
    if (error.code === 'ENOENT' || error.status === 404) {
      return res.status(404).json({ message: 'File Excel LISTUNG belum tersedia.' });
    }
    console.error('Gagal membaca Excel LISTUNG:', error.message);
    return res.status(500).json({ message: 'Gagal membaca file Excel LISTUNG.' });
  });
});

router.get('/balances', async (req, res) => {
  if (storage.mode !== 'mysql') return res.status(501).json({ message: 'Penyimpanan MySQL belum diaktifkan.' });
  const { targetDate = null, latestDate, office = '', ao = '', keyword = '', collectibility = '' } = req.query;
  const page = Number(req.query.page || 1);
  const pageSize = Number(req.query.pageSize || 50);
  if (!validDate(latestDate) || (targetDate !== null && (!validDate(targetDate) || targetDate.slice(0, 7) !== latestDate.slice(0, 7))) ||
      !['', '01', '02', '03'].includes(office) || typeof ao !== 'string' || ao.length > 191 ||
      typeof keyword !== 'string' || keyword.length > 200 || !['', '1', '2', '3', '4', '5'].includes(collectibility) ||
      !Number.isSafeInteger(page) || page < 1 || ![30, 50].includes(pageSize)) {
    return res.status(400).json({ message: 'Parameter saldo LISTUNG tidak valid.' });
  }
  try {
    const data = await storage.getBalancePage({ targetDate, latestDate, office, ao, keyword: keyword.trim(), collectibility, page, pageSize });
    return res.json({ data });
  } catch (error) {
    console.error('Gagal membaca saldo LISTUNG MySQL:', error.message);
    return res.status(500).json({ message: 'Gagal membaca saldo LISTUNG.' });
  }
});

router.post('/report', requireAdmin, (req, res) => {
  upload.single('file')(req, res, async (error) => {
    try {
      if (error) return res.status(400).json({ message: 'Upload gagal. Maksimal ukuran file 40 MB.' });
      const { date, kind, type } = req.body || {};
      const validType = type === 'listung' || (type === 'settlement' && kind === 'daily');
      if (!validDate(date) || !['target', 'daily'].includes(kind) || !validType ||
          !req.file || !req.file.size || !/\.xlsx?$/i.test(req.file.originalname)) {
        return res.status(400).json({ message: 'Tanggal, jenis laporan, atau file Excel tidak valid.' });
      }
      let metadata = null;
      if (storage.mode === 'mysql') {
        try {
          if (type === 'listung' && req.body.groups !== undefined) {
            const groups = JSON.parse(req.body.groups);
            const invalid = validateSnapshot(date, kind, groups);
            if (invalid) return res.status(400).json({ message: invalid });
            metadata = { groups, marginPolicy: req.body.marginPolicy === 'exclude-product-27' ? req.body.marginPolicy : undefined };
          } else if (type === 'settlement' && req.body.rows !== undefined) {
            const rows = JSON.parse(req.body.rows);
            const mode = req.body.mode || 'daily';
            const invalid = validateSettlements(date, rows, mode);
            if (invalid) return res.status(400).json({ message: invalid });
            metadata = { rows, mode };
          }
        } catch {
          return res.status(400).json({ message: 'Data ringkasan unggahan tidak valid.' });
        }
      }
      const result = await saveReport(date, kind, req.file.path, type, metadata);
      return res.json({ message: 'File laporan berhasil disimpan.', metadataSaved: result?.metadataSaved === true });
    } catch (error) {
      console.error('Gagal menyimpan file laporan:', error.message);
      return res.status(500).json({ message: 'Gagal menyimpan file laporan.' });
    } finally {
      if (req.file?.path) await fs.unlink(req.file.path).catch(() => {});
    }
  });
});

router.post('/', requireAdmin, async (req, res) => {
  const { date, kind, groups, marginPolicy } = req.body || {};
  const invalid = validateSnapshot(date, kind, groups);
  if (invalid) return res.status(400).json({ message: invalid });

  try {
    const policy = marginPolicy === 'exclude-product-27' ? marginPolicy : undefined;
    await saveSnapshot(date, kind, groups, policy);
    res.json({ message: 'Data LISTUNG berhasil disimpan.' });
  } catch (error) {
    console.error('Gagal menyimpan LISTUNG:', error.message);
    res.status(500).json({ message: 'Gagal menyimpan file LISTUNG.' });
  }
});

module.exports = router;
