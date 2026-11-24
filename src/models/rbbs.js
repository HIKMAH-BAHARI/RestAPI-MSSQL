const dbPool = require('../config/databaseUser');
const mssql = require('mssql');

const getAllRbb = (pool = dbPool) => {
    const SQLQuery = `select keterangan, rbb from tb_lapm`;
  
    return pool.query(SQLQuery);
  };

module.exports = {
    getAllRbb
}