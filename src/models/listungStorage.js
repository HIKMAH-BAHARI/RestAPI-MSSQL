const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { createRequestCache } = require('./requestCache');

const storageRoot = path.resolve(process.env.LISTUNG_STORAGE_DIR || path.join(__dirname, '..', '..', 'data', 'listung'));
const jsonCache = createRequestCache({
  ttlMs: 30000,
  maxEntries: 64,
  canCache: result => result.bytes <= 256 * 1024
});
let settlementWrites = Promise.resolve();

async function readJson(filename) {
  const result = await jsonCache.get(filename, async () => {
    try {
      const content = await fs.readFile(filename);
      return { value: JSON.parse(content.toString('utf8')), bytes: content.length };
    } catch (error) {
      if (error.code === 'ENOENT') return { value: null, bytes: 0 };
      throw error;
    }
  });
  return result.value;
}

async function getUploadDirectory() {
  const directory = path.join(storageRoot, '.uploads');
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  return directory;
}

async function saveReport(date, kind, uploadPath, type = 'listung') {
  const directory = path.join(storageRoot, date.slice(0, 7), 'reports', kind, date);
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  const filename = type === 'settlement' ? 'pelunasan.excel' : 'listung.excel';
  await fs.chmod(uploadPath, 0o600);
  await fs.rename(uploadPath, path.join(directory, filename));
}

function getListungReportPath(date, kind) {
  return path.join(storageRoot, date.slice(0, 7), 'reports', kind, date, 'listung.excel');
}

async function writeSettlementDay(date, rows) {
  const directory = path.join(storageRoot, date.slice(0, 7), 'settlements');
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  const temporary = path.join(directory, randomUUID() + '.tmp');
  const destination = path.join(directory, date + '.json');
  try {
    await fs.writeFile(temporary, JSON.stringify({ date, rows }), { flag: 'wx', mode: 0o600 });
    await fs.rename(temporary, destination);
    jsonCache.invalidate(destination);
  } catch (error) {
    await fs.unlink(temporary).catch(() => {});
    throw error;
  }
}

function saveSettlements(date, rows, mode = 'daily') {
  const write = settlementWrites.then(async () => {
    if (mode === 'daily') {
      await writeSettlementDay(date, rows);
      return;
    }

    const byDate = new Map();
    for (const row of rows) {
      if (!byDate.has(row.tgllunas)) byDate.set(row.tgllunas, []);
      byDate.get(row.tgllunas).push(row);
    }
    const cursor = new Date(date.slice(0, 7) + '-01T00:00:00Z');
    while (cursor.toISOString().slice(0, 10) <= date) {
      const day = cursor.toISOString().slice(0, 10);
      await writeSettlementDay(day, byDate.get(day) || []);
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  });
  settlementWrites = write.catch(() => {});
  return write;
}

async function readSettlements(dateStart, dateEnd) {
  const uploads = [];
  const missingDates = [];
  const cursor = new Date(dateStart + 'T00:00:00Z');
  while (cursor.toISOString().slice(0, 10) <= dateEnd) {
    const date = cursor.toISOString().slice(0, 10);
    const filename = path.join(storageRoot, date.slice(0, 7), 'settlements', date + '.json');
    const upload = await readJson(filename);
    if (upload) uploads.push(upload);
    else missingDates.push(date);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return {
    rows: uploads.flatMap(upload => upload.rows),
    days: uploads.map(upload => ({ date: upload.date, count: upload.rows.length })),
    missingDates,
    complete: missingDates.length === 0
  };
}

async function getSettlements(dateStart, dateEnd) {
  // Wait for cumulative uploads to finish before returning a consistent range.
  while (true) {
    const pending = settlementWrites;
    await pending;
    const result = await readSettlements(dateStart, dateEnd);
    if (pending === settlementWrites) return result;
  }
}

async function getSnapshots(month) {
  const directory = path.join(storageRoot, month);
  let entries;

  try {
    entries = await fs.readdir(directory);
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }

  const files = entries.filter(name => name === 'target.json' || /^\d{4}-\d{2}-\d{2}\.json$/.test(name));
  const snapshots = await Promise.all(files.map(name => readJson(path.join(directory, name))));
  return snapshots.filter(Boolean).sort((a, b) => a.date.localeCompare(b.date));
}

async function saveSnapshot(date, kind, groups, marginPolicy) {
  const directory = path.join(storageRoot, date.slice(0, 7));
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });

  const filename = kind === 'target' ? 'target.json' : date + '.json';
  const destination = path.join(directory, filename);
  const temporary = path.join(directory, randomUUID() + '.tmp');
  try {
    await fs.writeFile(temporary, JSON.stringify({ date, kind, groups, marginPolicy }), { flag: 'wx', mode: 0o600 });
    await fs.rename(temporary, destination);
    jsonCache.invalidate(destination);
  } catch (error) {
    await fs.unlink(temporary).catch(() => {});
    throw error;
  }
}

const mode = process.env.LISTUNG_STORAGE_MODE || 'files';
if (!['files', 'mysql'].includes(mode)) throw new Error('LISTUNG_STORAGE_MODE harus files atau mysql.');

module.exports = mode === 'mysql'
  ? { mode, ...require('./listungMysqlStorage') }
  : { mode, getSnapshots, saveSnapshot, saveReport, saveSettlements, getSettlements, getListungReportPath, getUploadDirectory };
