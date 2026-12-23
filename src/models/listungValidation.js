function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validateSnapshot(date, kind, groups) {
  if (!validDate(date) || !['target', 'daily'].includes(kind) ||
      !Array.isArray(groups) || !groups.length || groups.length > 500) {
    return 'Data unggahan LISTUNG tidak valid.';
  }
  const keys = new Set();
  for (const group of groups) {
    if (!group || !['01', '02', '03'].includes(group.office) ||
        typeof group.ao !== 'string' || !group.ao.trim() || group.ao.length > 100 ||
        !Number.isSafeInteger(group.count) || group.count < 1 ||
        !Number.isSafeInteger(group.marginCents)) return 'Ringkasan AO atau nominal LISTUNG tidak valid.';
    const key = JSON.stringify([group.office, group.ao]);
    if (keys.has(key)) return 'Grup AO dan kantor duplikat.';
    keys.add(key);
  }
  return null;
}

function validateSettlements(date, rows, mode = 'daily') {
  if (!validDate(date) || !Array.isArray(rows) || !['daily', 'cumulative'].includes(mode)) {
    return 'Data pelunasan harian tidak valid.';
  }
  const contracts = new Set();
  for (const row of rows) {
    const transactionDate = row?.tgllunas;
    const matchesRange = mode === 'cumulative'
      ? validDate(transactionDate) && transactionDate.slice(0, 7) === date.slice(0, 7) && transactionDate <= date
      : transactionDate === date;
    if (!row || !matchesRange || typeof row.nokontrak !== 'string' || !row.nokontrak.trim() ||
        row.nokontrak.length > 191 || contracts.has(row.nokontrak) ||
        !['01', '02', '03'].includes(row.kdloc) || typeof row.kdaoh !== 'string' || row.kdaoh.length > 191 ||
        typeof row.nama !== 'string' || !Number.isFinite(row.saldolunasmargin) ||
        !['saldolunaspokok', 'saldolunas', 'nom_diskon'].every(key => row[key] == null || Number.isFinite(row[key]))) {
      return 'Baris pelunasan tidak valid atau nomor kontrak duplikat.';
    }
    contracts.add(row.nokontrak);
  }
  return null;
}

module.exports = { validDate, validateSnapshot, validateSettlements };
