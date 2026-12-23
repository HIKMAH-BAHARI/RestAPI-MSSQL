const sql = require('mssql');
const currentPool = require('../config/databases');
const customers = require('./customers');
const { getSettlements } = require('./listungStorage');
const { cacheSqlRead } = require('./requestCache');

async function getJournal(dateStart, dateEnd, pool) {
  const { recordset } = await pool.request()
    .input('dateStart', sql.VarChar(8), dateStart)
    .input('dateEnd', sql.VarChar(8), dateEnd)
    .query(`
      SELECT F.kdloc, F.kdaoh, M.tgltrn AS transactionDate,
        SUM(COALESCE(M.angsmdl, 0)) AS angsmdl,
        SUM(COALESCE(M.angsmgn, 0)) AS angsmgn,
        SUM(COALESCE(M.lunasmdl, 0)) AS lunasmdl,
        SUM(COALESCE(M.lunasmgn, 0)) AS lunasmgn,
        SUM(COALESCE(M.dropmdl, 0)) AS dropmdl,
        SUM(COALESCE(M.dropmgn, 0)) AS dropmgn,
        SUM(COALESCE(M.discount, 0)) AS discount
      FROM TOFLMC M
      INNER JOIN TOFLMB F ON F.nokontrak = M.nokontrak
      WHERE M.tgltrn BETWEEN @dateStart AND @dateEnd
        AND F.kdloc BETWEEN '01' AND '03'
        AND EXISTS (SELECT 1 FROM dbo.fn_restricted_laporan(F.stsrest))
      GROUP BY GROUPING SETS ((F.kdloc, F.kdaoh), (F.kdloc, F.kdaoh, M.tgltrn))
    `);
  return recordset;
}

function groupRows(rows, fields) {
  const groups = new Map();
  for (const row of rows) {
    const office = String(row.kdloc ?? '').trim();
    if (!['01', '02', '03'].includes(office)) continue;
    const ao = String(row.kdaoh ?? '').trim() || '(Tanpa AO)';
    const key = JSON.stringify([office, ao]);
    const group = groups.get(key) || { office, ao, count: 0, ...Object.fromEntries(fields.map(field => [field, 0])) };
    group.count += 1;
    for (const field of fields) {
      group[field] = row[field] == null || group[field] == null
        ? null
        : group[field] + Number(row[field]);
    }
    groups.set(key, group);
  }
  return Array.from(groups.values());
}

async function getSources(dateStart, dateEnd, pool = currentPool) {
  const isoDate = value => `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
  const rangeKey = `${dateStart}:${dateEnd}`;
  const sources = {
    journal: cacheSqlRead(pool, `listung:journal:${rangeKey}`, () => getJournal(dateStart, dateEnd, pool).then(rows => {
      const normalized = rows.map(({ transactionDate, ...row }) => ({
        ...row,
        office: String(row.kdloc).trim(),
        ao: String(row.kdaoh ?? '').trim() || '(Tanpa AO)',
        date: transactionDate == null ? null : isoDate(String(transactionDate).trim())
      }));
      return {
        rows: normalized.filter(row => row.date == null),
        history: normalized.filter(row => row.date != null)
      };
    })),
    disbursement: cacheSqlRead(pool, `listung:disbursement:${rangeKey}`, () =>
      customers.getAllRealisasi(dateStart, dateEnd, pool)
        .then(rows => groupRows(rows, ['nominalrp']))),
    settlement: getSettlements(isoDate(dateStart), isoDate(dateEnd))
      .then(result => ({
        ...result,
        rows: groupRows(result.rows, ['saldolunaspokok', 'saldolunasmargin', 'saldolunas', 'nom_diskon'])
      }))
  };

  const names = Object.keys(sources);
  const results = await Promise.allSettled(Object.values(sources));
  return Object.fromEntries(results.map((result, index) => {
    const name = names[index];
    if (result.status === 'fulfilled') {
      return [name, name === 'disbursement' ? { rows: result.value } : result.value];
    }
    console.error('Gagal membaca sumber monitoring:', name, result.reason?.message);
    return [name, { error: 'Data sumber gagal dimuat.' }];
  }));
}

module.exports = { getSources };
