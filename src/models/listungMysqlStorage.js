const fs = require('node:fs/promises');
const { createReadStream } = require('node:fs');
const { createHash } = require('node:crypto');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const os = require('node:os');
const path = require('node:path');
const { getListungMysqlPool } = require('../config/listungMysql');
const { createRequestCache } = require('./requestCache');
const { readBalanceIndex } = require('./listungBalanceIndex');

const snapshotCache = createRequestCache({ ttlMs: 15000, maxEntries: 12 });
const makeSettlementCache = () => createRequestCache({
  ttlMs: 15000, maxEntries: 12, canCache: result => result.rows.length <= 2000
});
const makeBalanceCache = () => createRequestCache({ ttlMs: 15000, maxEntries: 64 });
let settlementCache = makeSettlementCache();
let balanceCache = makeBalanceCache();

async function transaction(action) {
  const connection = await getListungMysqlPool().getConnection();
  try {
    await connection.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await connection.beginTransaction();
    const result = await action(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback().catch(() => {});
    throw error;
  } finally {
    connection.release();
  }
}

function jsonValue(value) {
  return typeof value === 'string' ? JSON.parse(value) : value;
}

async function insertBatches(connection, query, rows, size = 100) {
  for (let offset = 0; offset < rows.length; offset += size) {
    await connection.query(query, [rows.slice(offset, offset + size)]);
  }
}

async function getUploadDirectory() {
  const directory = path.join(os.tmpdir(), 'hikmah-listung-uploads');
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  return directory;
}

async function writeSnapshot(connection, date, kind, groups, marginPolicy, ifMissing = false) {
  const month = date.slice(0, 7);
  const key = kind === 'target' ? `${month}-01` : date;
  const groupsJson = JSON.stringify(groups);
  const policy = marginPolicy ?? null;
  if (ifMissing) {
    const [existing] = await connection.execute(`SELECT report_date, margin_policy, groups_json
      FROM listung_snapshots WHERE report_month=? AND kind=? AND snapshot_key=? FOR UPDATE`, [month, kind, key]);
    if (existing.length) {
      const old = existing[0];
      return old.report_date === date && old.margin_policy === policy &&
        JSON.stringify(jsonValue(old.groups_json)) === groupsJson ? 'skipped' : 'conflict';
    }
  }
  await connection.execute(`INSERT INTO listung_snapshots
      (report_month, kind, snapshot_key, report_date, margin_policy, groups_json) VALUES (?,?,?,?,?,?)
      ON DUPLICATE KEY UPDATE report_date=VALUES(report_date), margin_policy=VALUES(margin_policy), groups_json=VALUES(groups_json)`,
    [month, kind, key, date, policy, groupsJson]);
  return 'saved';
}

async function saveSnapshot(date, kind, groups, marginPolicy, ifMissing = false) {
  const result = await transaction(connection => writeSnapshot(connection, date, kind, groups, marginPolicy, ifMissing));
  snapshotCache.invalidate(date.slice(0, 7));
  return result;
}

function getSnapshots(month) {
  return snapshotCache.get(month, async () => {
    const [rows] = await getListungMysqlPool().execute(`SELECT report_date, kind, margin_policy, groups_json
      FROM listung_snapshots WHERE report_month=? ORDER BY report_date, kind`, [month]);
    return rows.map(row => ({ date: row.report_date, kind: row.kind,
      marginPolicy: row.margin_policy ?? undefined, groups: jsonValue(row.groups_json) }));
  });
}

async function writeSettlementDay(connection, date, rows, ifMissing = false) {
  if (ifMissing) {
    const [days] = await connection.execute('SELECT row_count FROM listung_settlement_days WHERE report_date=? FOR UPDATE', [date]);
    if (days.length) {
      const [existing] = await connection.execute('SELECT row_json FROM listung_settlement_rows WHERE report_date=? ORDER BY row_order', [date]);
      return JSON.stringify(existing.map(row => jsonValue(row.row_json))) === JSON.stringify(rows) ? 'skipped' : 'conflict';
    }
  }
  await connection.execute(`INSERT INTO listung_settlement_days (report_date, row_count) VALUES (?,?)
    ON DUPLICATE KEY UPDATE row_count=VALUES(row_count)`, [date, rows.length]);
  await connection.execute('DELETE FROM listung_settlement_rows WHERE report_date=?', [date]);
  await insertBatches(connection, `INSERT INTO listung_settlement_rows
    (report_date, nokontrak, row_order, nama, kdloc, kdaoh, saldolunaspokok, saldolunasmargin, saldolunas, nom_diskon, row_json) VALUES ?`,
  rows.map((row, index) => [date, row.nokontrak, index, row.nama, row.kdloc, row.kdaoh,
    row.saldolunaspokok ?? null, row.saldolunasmargin, row.saldolunas ?? null, row.nom_diskon ?? null, JSON.stringify(row)]));
  return 'saved';
}

async function writeSettlements(connection, date, rows, mode, ifMissing) {
  if (mode === 'daily') return writeSettlementDay(connection, date, rows, ifMissing);
  const byDate = new Map();
  for (const row of rows) {
    if (!byDate.has(row.tgllunas)) byDate.set(row.tgllunas, []);
    byDate.get(row.tgllunas).push(row);
  }
  const cursor = new Date(date.slice(0, 7) + '-01T00:00:00Z');
  while (cursor.toISOString().slice(0, 10) <= date) {
    const day = cursor.toISOString().slice(0, 10);
    await writeSettlementDay(connection, day, byDate.get(day) || [], ifMissing);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return 'saved';
}

async function saveSettlements(date, rows, mode = 'daily', ifMissing = false) {
  const result = await transaction(connection => writeSettlements(connection, date, rows, mode, ifMissing));
  settlementCache = makeSettlementCache();
  return result;
}

async function getSettlements(dateStart, dateEnd) {
  const result = await settlementCache.get(`${dateStart}:${dateEnd}`, async () => {
    const [records] = await getListungMysqlPool().execute(`SELECT d.report_date, d.row_count, r.row_json
      FROM listung_settlement_days d LEFT JOIN listung_settlement_rows r ON r.report_date=d.report_date
      WHERE d.report_date BETWEEN ? AND ? ORDER BY d.report_date, r.row_order`, [dateStart, dateEnd]);
    const days = new Map();
    const rows = [];
    for (const record of records) {
      days.set(record.report_date, { date: record.report_date, count: record.row_count });
      if (record.row_json != null) rows.push(jsonValue(record.row_json));
    }
    const missingDates = [];
    const cursor = new Date(dateStart + 'T00:00:00Z');
    while (cursor.toISOString().slice(0, 10) <= dateEnd) {
      const date = cursor.toISOString().slice(0, 10);
      if (!days.has(date)) missingDates.push(date);
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return { rows, days: Array.from(days.values()), missingDates, complete: missingDates.length === 0 };
  });
  // Some callers sort the returned rows; keep the shared cache order intact.
  return { ...result, rows: [...result.rows] };
}

async function getFileHash(filename) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(filename)) hash.update(chunk);
  return hash.digest('hex');
}

async function saveReport(date, kind, filename, type = 'listung', metadata = null, ifMissing = false) {
  const stat = await fs.stat(filename);
  const fileHash = await getFileHash(filename);
  if (ifMissing) {
    const [existing] = await getListungMysqlPool().execute(`SELECT file_hash FROM listung_reports
      WHERE report_date=? AND kind=? AND report_type=?`, [date, kind, type]);
    if (existing.length) return { status: existing[0].file_hash === fileHash ? 'skipped' : 'conflict', indexed: null };
  }
  const balances = type === 'listung' ? await readBalanceIndex(filename).catch(() => null) : null;
  const result = await transaction(async connection => {
    const [existing] = await connection.execute(`SELECT report_id, file_hash FROM listung_reports
      WHERE report_date=? AND kind=? AND report_type=? FOR UPDATE`, [date, kind, type]);
    if (ifMissing && existing.length) {
      return { status: existing[0].file_hash === fileHash ? 'skipped' : 'conflict', indexed: null };
    }
    let reportId;
    if (existing.length) {
      reportId = existing[0].report_id;
      await connection.execute('UPDATE listung_reports SET byte_size=?, file_hash=?, balances_ready=? WHERE report_id=?',
        [stat.size, fileHash, Number(balances != null), reportId]);
      await connection.execute('DELETE FROM listung_report_chunks WHERE report_id=?', [reportId]);
      await connection.execute('DELETE FROM listung_balance_rows WHERE report_id=?', [reportId]);
    } else {
      const [insert] = await connection.execute(`INSERT INTO listung_reports
        (report_date, kind, report_type, byte_size, file_hash, balances_ready) VALUES (?,?,?,?,?,?)`,
      [date, kind, type, stat.size, fileHash, Number(balances != null)]);
      reportId = insert.insertId;
    }
    let index = 0;
    for await (const chunk of createReadStream(filename, { highWaterMark: 256 * 1024 })) {
      await connection.execute('INSERT INTO listung_report_chunks (report_id, chunk_no, file_content) VALUES (?,?,?)',
        [reportId, index++, chunk]);
    }
    if (balances) {
      await insertBatches(connection, `INSERT INTO listung_balance_rows
        (report_id, contract, row_order, name, office, ao, collectibility, kol_order, balance_cents, arrears_cents, bill_cents) VALUES ?`,
      balances.map((row, rowIndex) => {
        const kol = Number(row.collectibility);
        const order = Number.isInteger(kol) && kol >= -2147483648 && kol <= 2147483647 ? kol : 0;
        return [reportId, row.contract, rowIndex, row.name, row.office, row.ao,
          row.collectibility, order, row.balance, row.arrears, row.bill];
      }));
    }
    if (metadata) {
      if (type === 'listung') await writeSnapshot(connection, date, kind, metadata.groups, metadata.marginPolicy);
      else await writeSettlements(connection, date, metadata.rows, metadata.mode, false);
    }
    return { status: 'saved', indexed: type === 'listung' ? balances != null : null, metadataSaved: Boolean(metadata) };
  });
  if (result.status === 'saved') {
    balanceCache = makeBalanceCache();
    snapshotCache.invalidate(date.slice(0, 7));
    if (type === 'settlement') settlementCache = makeSettlementCache();
  }
  return result;
}

async function sendListungReport(req, res, date, kind) {
  const connection = await getListungMysqlPool().getConnection();
  try {
    await connection.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await connection.beginTransaction();
    const [reports] = await connection.execute(`SELECT report_id, byte_size, file_hash FROM listung_reports
      WHERE report_date=? AND kind=? AND report_type='listung'`, [date, kind]);
    if (!reports.length) {
      await connection.commit();
      return res.status(404).json({ message: 'File Excel LISTUNG belum tersedia.' });
    }
    const report = reports[0];
    res.set('Cache-Control', 'private, max-age=0, must-revalidate');
    res.set('ETag', `"${report.file_hash}"`);
    if (req.fresh) {
      await connection.commit();
      return res.status(304).end();
    }
    res.type('application/octet-stream').set('Content-Length', String(report.byte_size));
    const stream = connection.connection.query('SELECT file_content FROM listung_report_chunks WHERE report_id=? ORDER BY chunk_no',
      [report.report_id]).stream({ highWaterMark: 2 });
    const unpack = new Transform({ writableObjectMode: true, transform(row, encoding, callback) {
      callback(null, row.file_content);
    } });
    await pipeline(stream, unpack, res);
    await connection.commit();
  } catch (error) {
    await connection.rollback().catch(() => {});
    throw error;
  } finally {
    connection.release();
  }
}

function getBalancePage(filters) {
  return balanceCache.get(JSON.stringify(filters), () => transaction(async connection => {
    const { targetDate, latestDate, office, ao, keyword, collectibility, page, pageSize } = filters;
    const [reports] = await connection.execute(`SELECT report_id, kind, balances_ready FROM listung_reports
      WHERE report_type='listung' AND ((report_date=? AND kind='daily') OR (report_date=? AND kind='target'))`,
    [latestDate, targetDate]);
    const current = reports.find(report => report.kind === 'daily' && report.balances_ready);
    const opening = reports.find(report => report.kind === 'target' && report.balances_ready);
    if (!current) return { available: false };
    const where = ['c.report_id=?'];
    const params = [current.report_id];
    if (office) { where.push('c.office=?'); params.push(office); }
    if (ao) { where.push('c.ao=?'); params.push(ao); }
    if (collectibility) { where.push('c.collectibility=?'); params.push(collectibility); }
    if (keyword) {
      where.push('(LOCATE(LOWER(?), LOWER(c.name))>0 OR LOCATE(LOWER(?), LOWER(c.contract))>0)');
      params.push(keyword, keyword);
    }
    const condition = where.join(' AND ');
    const [[count]] = await connection.execute(`SELECT COUNT(*) AS total FROM listung_balance_rows c WHERE ${condition}`, params);
    const total = Number(count.total);
    const currentPage = Math.min(page, Math.max(1, Math.ceil(total / pageSize)));
    const [rows] = await connection.query(`SELECT c.contract, c.name, c.ao, c.collectibility,
      o.balance_cents AS openingBalance, c.balance_cents AS currentBalance,
      c.arrears_cents AS arrears, c.bill_cents AS bill
      FROM listung_balance_rows c LEFT JOIN listung_balance_rows o ON o.report_id=? AND o.contract=c.contract
      WHERE ${condition} ORDER BY c.kol_order DESC, c.row_order ASC LIMIT ? OFFSET ?`,
    [opening?.report_id ?? null, ...params, pageSize, (currentPage - 1) * pageSize]);
    const number = value => value == null ? null : Number(value);
    return { available: true, openingUnavailable: !opening, total, page: currentPage, rows: rows.map(row => {
      const openingBalance = number(row.openingBalance);
      const currentBalance = number(row.currentBalance);
      const incoming = openingBalance == null || currentBalance == null ? null : currentBalance - openingBalance;
      return { ...row, openingBalance, currentBalance, incomingFunds: Number.isSafeInteger(incoming) ? incoming : null,
        arrears: number(row.arrears), bill: number(row.bill) };
    }) };
  }));
}

module.exports = { getUploadDirectory, getSnapshots, saveSnapshot, getSettlements, saveSettlements, saveReport, sendListungReport, getBalancePage };
