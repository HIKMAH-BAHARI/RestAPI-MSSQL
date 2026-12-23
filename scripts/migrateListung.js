const path = require('node:path');
const fs = require('node:fs/promises');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { prepareListungMysql, closeListungMysqlPool } = require('../src/config/listungMysql');
const mysqlStorage = require('../src/models/listungMysqlStorage');
const { validDate, validateSnapshot, validateSettlements } = require('../src/models/listungValidation');

const storageRoot = path.resolve(process.env.LISTUNG_STORAGE_DIR || path.join(__dirname, '..', 'data', 'listung'));
const options = new Set(process.argv.slice(2));

async function entries(directory) {
  try {
    return await fs.readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

async function readJson(filename) {
  return JSON.parse(await fs.readFile(filename, 'utf8'));
}

async function scanHistory() {
  const snapshots = [];
  const settlements = [];
  const reports = [];
  for (const entry of await entries(storageRoot)) {
    const month = entry.name;
    if (!entry.isDirectory() || !validDate(`${month}-01`)) continue;
    const directory = path.join(storageRoot, month);
    for (const file of await entries(directory)) {
      if (!file.isFile() || (file.name !== 'target.json' && !/^\d{4}-\d{2}-\d{2}\.json$/.test(file.name))) continue;
      const snapshot = await readJson(path.join(directory, file.name));
      const error = validateSnapshot(snapshot.date, snapshot.kind, snapshot.groups);
      const expected = snapshot.kind === 'target' ? 'target.json' : `${snapshot.date}.json`;
      if (error || snapshot.date.slice(0, 7) !== month || expected !== file.name) {
        throw new Error(`Snapshot ${month}/${file.name} tidak valid.`);
      }
      snapshots.push(snapshot);
    }
    const settlementDirectory = path.join(directory, 'settlements');
    for (const file of await entries(settlementDirectory)) {
      if (!file.isFile() || !/^\d{4}-\d{2}-\d{2}\.json$/.test(file.name)) continue;
      const settlement = await readJson(path.join(settlementDirectory, file.name));
      if (validateSettlements(settlement.date, settlement.rows) || settlement.date.slice(0, 7) !== month ||
          `${settlement.date}.json` !== file.name) throw new Error(`Pelunasan ${month}/${file.name} tidak valid.`);
      settlements.push(settlement);
    }
    for (const kind of ['target', 'daily']) {
      const reportDirectory = path.join(directory, 'reports', kind);
      for (const folder of await entries(reportDirectory)) {
        if (!folder.isDirectory() || !validDate(folder.name) || folder.name.slice(0, 7) !== month) continue;
        const dayDirectory = path.join(reportDirectory, folder.name);
        for (const file of await entries(dayDirectory)) {
          if (!file.isFile() || !['listung.excel', 'pelunasan.excel'].includes(file.name)) continue;
          const filename = path.join(dayDirectory, file.name);
          const type = file.name === 'pelunasan.excel' ? 'settlement' : 'listung';
          const stat = await fs.stat(filename);
          reports.push({ date: folder.name, kind, type, filename, bytes: stat.size });
        }
      }
    }
  }
  return { snapshots, settlements, reports };
}

async function run() {
  if ([...options].some(option => !['--dry-run', '--schema-only'].includes(option)) || options.size > 1) {
    throw new Error('Gunakan --dry-run, --schema-only, atau tanpa argumen untuk migrasi.');
  }
  if (options.has('--schema-only')) {
    await prepareListungMysql();
    console.log('Tabel MySQL LISTUNG berhasil disiapkan.');
    return;
  }
  await fs.access(storageRoot);
  const { snapshots, settlements, reports } = await scanHistory();
  const totalBytes = reports.reduce((sum, report) => sum + report.bytes, 0);
  console.log(`Ditemukan ${snapshots.length} snapshot LISTUNG, ${settlements.length} tanggal pelunasan, dan ${reports.length} file Excel (${(totalBytes / 1048576).toFixed(2)} MB).`);
  if (options.has('--dry-run')) return;
  await prepareListungMysql();
  const counts = { saved: 0, skipped: 0, conflict: 0, failed: 0, unindexed: 0 };
  async function migrate(label, task) {
    try {
      const result = await task();
      const status = typeof result === 'string' ? result : result.status;
      counts[status]++;
      if (result?.indexed === false) counts.unindexed++;
      if (status === 'conflict' || result?.indexed === false) console.warn(`${label}: ${status === 'conflict' ? 'data MySQL sudah berbeda, dilewati' : 'arsip tersimpan, indeks saldo tidak tersedia'}.`);
    } catch (error) {
      counts.failed++;
      console.error(`${label}: gagal migrasi (${error.code || error.name}).`);
    }
  }
  for (const report of reports) {
    await migrate(`Excel ${report.type} ${report.kind} ${report.date}`, () =>
      mysqlStorage.saveReport(report.date, report.kind, report.filename, report.type, null, true));
  }
  for (const snapshot of snapshots) {
    await migrate(`Snapshot ${snapshot.kind} ${snapshot.date}`, () =>
      mysqlStorage.saveSnapshot(snapshot.date, snapshot.kind, snapshot.groups, snapshot.marginPolicy, true));
  }
  for (const settlement of settlements) {
    await migrate(`Pelunasan ${settlement.date}`, () =>
      mysqlStorage.saveSettlements(settlement.date, settlement.rows, 'daily', true));
  }
  console.log(`Migrasi selesai. Tersimpan: ${counts.saved}, sudah sama: ${counts.skipped}, konflik: ${counts.conflict}, gagal: ${counts.failed}, Excel tanpa indeks: ${counts.unindexed}.`);
  if (counts.conflict || counts.failed) process.exitCode = 1;
}

run().catch(error => {
  console.error('Migrasi gagal:', error.code || error.message);
  process.exitCode = 1;
}).finally(closeListungMysqlPool);
