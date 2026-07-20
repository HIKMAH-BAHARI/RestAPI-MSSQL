const dbPool = require('../config/databases');

const getTunggakanPusat = async () => {
  const SQLQuery = `

SELECT

    F.nokontrak,

    F.nama,

    C.hp,

    C.alamat,

    A.nmao,

    F.kdloc,

    F.kdprd,

    F.tgleff,

    F.tglexp,

    F.jw,

    F.mdlawal,

    F.osmdlc,

    F.osmgnc,

    (
      SELECT SUM (TOFLMB.osmdlc) from TOFLMB
    ) AS total_os,

    F.HARITGKMDL,

    F.HARITGKMGN,

    CASE

        WHEN F.HARITGKMDL >= F.HARITGKMGN

        THEN F.HARITGKMDL

        ELSE F.HARITGKMGN

    END AS hari_tunggakan,

    F.colbaru

FROM TOFLMB F

LEFT JOIN mCIF C

ON F.nocif=C.nocif

LEFT JOIN AO A

ON F.kdaoh=A.kdao

WHERE

F.stsrec IN('A','N')

AND

F.stsacc NOT IN('W','C')

ORDER BY

hari_tunggakan DESC,

F.colbaru DESC,

F.nama
    `;

  return dbPool.query(SQLQuery);
};

module.exports = {
  getTunggakanPusat
};
