const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');

let pool;

function getListungMysqlPool() {
  if (pool) return pool;
  const { LISTUNG_MYSQL_HOST: host, LISTUNG_MYSQL_USER: user, LISTUNG_MYSQL_PASSWORD: password,
    LISTUNG_MYSQL_DATABASE: database, LISTUNG_MYSQL_CA: caPath } = process.env;
  if (!host || !user || !password || !database) {
    throw new Error('Konfigurasi LISTUNG_MYSQL_HOST, LISTUNG_MYSQL_USER, LISTUNG_MYSQL_PASSWORD dan LISTUNG_MYSQL_DATABASE belum lengkap.');
  }
  const port = Number(process.env.LISTUNG_MYSQL_PORT || 3306);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('LISTUNG_MYSQL_PORT tidak valid.');

  const sslEnabled = process.env.LISTUNG_MYSQL_SSL !== 'false';
  if (!sslEnabled && !['localhost', '127.0.0.1', '::1'].includes(host)) {
    throw new Error('Koneksi MySQL jarak jauh memerlukan TLS. Gunakan TLS atau SSH tunnel melalui localhost.');
  }
  const ssl = sslEnabled ? {
    rejectUnauthorized: true,
    verifyIdentity: true,
    ...(caPath ? { ca: fs.readFileSync(path.resolve(caPath)) } : {})
  } : undefined;

  pool = mysql.createPool({
    host, port, user, password, database, ssl,
    charset: 'utf8mb4',
    dateStrings: true,
    supportBigNumbers: true,
    waitForConnections: true,
    connectionLimit: 5,
    queueLimit: 50,
    enableKeepAlive: true,
    connectTimeout: 10000
  });
  return pool;
}

async function prepareListungMysql() {
  const connectionPool = getListungMysqlPool();
  const schema = fs.readFileSync(path.join(__dirname, '..', '..', 'sql', 'listung-mysql.sql'), 'utf8');
  for (const statement of schema.split(';').map(value => value.trim()).filter(Boolean)) {
    await connectionPool.query(statement);
  }
}

async function closeListungMysqlPool() {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}

module.exports = { getListungMysqlPool, prepareListungMysql, closeListungMysqlPool };
