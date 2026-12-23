const dbPool = require('../config/databases');
const { cacheSqlRead } = require('./requestCache');

const summary = async (pool = dbPool) => {
  const SQLQuery = `
    SELECT
        kdloc,

        CASE
            WHEN kdloc='01' THEN 'KCP Pusat'
            WHEN kdloc='02' THEN 'Batang'
            WHEN kdloc='03' THEN 'Purwokerto'
        END AS cabang,

        SUM(osmdlc) AS total_os,

        SUM(CASE WHEN colbaru='1' THEN osmdlc ELSE 0 END) AS os1,

        SUM(CASE WHEN colbaru='2' THEN osmdlc ELSE 0 END) AS os2,

        SUM(CASE WHEN colbaru IN ('3','4','5') THEN osmdlc ELSE 0 END) AS oskol

    FROM TOFLMB

    WHERE
        stsrec IN ('A','N')
        AND ststrn='*'
        AND stsacc NOT IN ('W','C')
        AND pokpby NOT IN ('12','18','30')
        AND kdloc IN ('01','02','03')

    GROUP BY
        kdloc

    ORDER BY
        kdloc
  `;

  const result = await cacheSqlRead(pool, 'dashboard:summary', () => pool.request().query(SQLQuery));

  const rows = result.recordset;

  const totalOS = rows.reduce((a, b) => a + Number(b.total_os || 0), 0);
  const totalOS1 = rows.reduce((a, b) => a + Number(b.os1 || 0), 0);
  const totalOS2 = rows.reduce((a, b) => a + Number(b.os2 || 0), 0);
  const totalKOL = rows.reduce((a, b) => a + Number(b.oskol || 0), 0);

  const data = rows.map((item) => ({
    ...item,

    persen_kantor_os1: totalOS === 0 ? 0 : Number(((item.os1 / totalOS) * 100).toFixed(2)),

    // Persen terhadap cabang
    persen_os1: item.total_os == 0 ? 0 : Number(((item.os1 / item.total_os) * 100).toFixed(2)),

    persen_os2: item.total_os == 0 ? 0 : Number(((item.os2 / item.total_os) * 100).toFixed(2)),

    persen_oskol: item.total_os == 0 ? 0 : Number(((item.oskol / item.total_os) * 100).toFixed(2)),

    // Persen terhadap seluruh kantor
    persen_total_os1: totalOS == 0 ? 0 : Number(((item.os1 / totalOS) * 100).toFixed(2)),

    persen_total_os2: totalOS == 0 ? 0 : Number(((item.os2 / totalOS) * 100).toFixed(2)),

    persen_total_oskol: totalOS == 0 ? 0 : Number(((item.oskol / totalOS) * 100).toFixed(2))
  }));

  return {
    rows: data,

    total: {
      total_os: totalOS,
      os1: totalOS1,
      os2: totalOS2,
      oskol: totalKOL,

      persen_kantor_os1: totalOS === 0 ? 0 : Number(((totalOS1 / totalOS) * 100).toFixed(2)),

      persen_kantor_os2: totalOS === 0 ? 0 : Number(((totalOS2 / totalOS) * 100).toFixed(2)),

      persen_kantor_oskol: totalOS === 0 ? 0 : Number(((totalKOL / totalOS) * 100).toFixed(2)),

      persen_total_os1: Number(data.reduce((a, b) => a + b.persen_total_os1, 0).toFixed(2)),

      persen_total_os2: Number(data.reduce((a, b) => a + b.persen_total_os2, 0).toFixed(2)),

      persen_total_oskol: Number(data.reduce((a, b) => a + b.persen_total_oskol, 0).toFixed(2))
    }
  };
};

module.exports = {
  summary
};
