const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');

function sumAmounts(row, first, second) {
  if (!Object.prototype.hasOwnProperty.call(row, first) || !Object.prototype.hasOwnProperty.call(row, second)) return null;
  const total = Math.round((Number(row[first] ?? 0) + Number(row[second] ?? 0)) * 100);
  return Number.isSafeInteger(total) ? total : null;
}

function parseBalances(rows) {
  if (!rows.length || !['nokontrak', 'kdaoh', 'kdloc', 'sahirrp'].every(key =>
    Object.prototype.hasOwnProperty.call(rows[0], key))) {
    return null;
  }
  const contracts = new Set();
  const result = [];
  for (const row of rows) {
    const contract = String(row.nokontrak ?? '').trim();
    const office = String(row.kdloc ?? '').trim().padStart(2, '0');
    const ao = String(row.kdaoh ?? '').trim() || '(Tanpa AO)';
    const name = String(row.nama ?? '').trim();
    const collectibility = String(row.colbaru ?? '').trim();
    const balance = row.sahirrp == null || row.sahirrp === '' ? null : Math.round(Number(row.sahirrp) * 100);
    if (!contract || contract.length > 191 || contracts.has(contract) || ao.length > 191 ||
        collectibility.length > 16 || !['01', '02', '03'].includes(office) ||
        (balance != null && !Number.isSafeInteger(balance))) return null;
    contracts.add(contract);
    result.push({ contract, office, ao, name, collectibility, balance,
      arrears: sumAmounts(row, 'tgkpok', 'tgkmgn'), bill: sumAmounts(row, 'tagmdl', 'tagmgn') });
  }
  return result;
}

function readBalanceIndex(filename) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(__filename, { workerData: filename });
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', code => {
      if (code !== 0) reject(new Error('Proses pembacaan Excel gagal.'));
    });
  });
}

if (!isMainThread) {
  try {
    const XLSX = require('xlsx');
    const workbook = XLSX.readFile(workerData);
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    parentPort.postMessage(parseBalances(XLSX.utils.sheet_to_json(sheet, { defval: null })));
  } catch {
    parentPort.postMessage(null);
  }
}

module.exports = { parseBalances, readBalanceIndex };
