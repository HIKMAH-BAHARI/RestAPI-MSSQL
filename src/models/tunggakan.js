const dbPool = require('../config/databases');
const mssql = require('mssql');
const productMapping = require('../helpers/productMapping');

// console.log('MODEL TUNGGAKAN TERLOAD');

const getTunggakan = async (params) => {
  let { kdloc, keyword, ao, kolek, hari, tanggal, produk } = params;
  //   let filterKdloc = '';

  if (Array.isArray(kdloc)) kdloc = kdloc[0];
  if (Array.isArray(keyword)) keyword = keyword[0];
  if (Array.isArray(ao)) ao = ao[0];
  if (Array.isArray(kolek)) kolek = kolek[0];
  if (Array.isArray(hari)) hari = hari[0];
  if (Array.isArray(tanggal)) tanggal = tanggal[0];

  kdloc = String(kdloc || 'ALL');
  keyword = String(keyword || '');
  ao = String(ao || '');
  kolek = String(kolek || '');
  hari = String(hari || '');
  tanggal = String(tanggal || '');

  let filterProduk = '';

  if (produk) {
    // Bisa menerima string maupun array
    const produkDipilih = Array.isArray(produk) ? produk : [produk];

    // Menggabungkan seluruh kdprd dari semua produk
    const semuaKdprd = produkDipilih.flatMap((item) => productMapping[item] || []);

    // Menghapus duplikasi
    const kdprdUnique = [...new Set(semuaKdprd)];
    // console.log('KDPRD =', kdprdUnique);
    // console.log('FILTER =', filterProduk);

    if (kdprdUnique.length > 0) {
      filterProduk = `AND F.kdprd IN (${kdprdUnique.map((x) => `'${x}'`).join(',')})`;
    }
  }

  //QUERY LISTUNG
  const SQLQuery = `
  SELECT
  F.nokontrak,
  F.nama,
  C.noid,
  C.hp,
  C.alamat,
  C.kelurahan,
  C.kecamatan,
  C.kota,
  J.kota AS kota_remidial,
  A.nmao AS nmao,
  F.kdloc,
  F.kdprd,
  F.kdaoh,
  F.tgleff,
  F.tglexp,
  F.jw,
  F.mdlawal,
  F.osmdlc,
  F.osmgnc,
  F.angsmdl,
  F.angsmgn,
  F.tgkmdl AS tunggakan_pokok,
  F.tgkmgn AS tunggakan_margin,
  S.singkat AS nama_produk,
  (F.tgkmdl + F.tgkmgn) AS total_tunggakan,

  ISNULL(
    (
      SELECT MAX(H.ke)
      FROM TOFLMBHP H
      WHERE
        H.nokontrak = F.nokontrak
        AND H.stsrec = 'A'
    ),
    0
  ) AS restrukturisasi_ke,

  ISNULL(
    (
      SELECT SUM(ISNULL(R.tagmdl, 0))
      FROM TOFRS R
      WHERE
        R.nokontrak = F.nokontrak
        AND R.thn = YEAR(GETDATE())
        AND R.bln = MONTH(GETDATE())
    ),
    0
  ) AS tagpokok,

  ISNULL(
    (
      SELECT SUM(ISNULL(R.tagmgn, 0))
      FROM TOFRS R
      WHERE
        R.nokontrak = F.nokontrak
        AND R.thn = YEAR(GETDATE())
        AND R.bln = MONTH(GETDATE())
    ),
    0
  ) AS tagbunga,

  ISNULL(
    (
      SELECT SUM(ISNULL(R.byrmdl, 0))
      FROM TOFRS R
      WHERE
        R.nokontrak = F.nokontrak
        AND R.thn = YEAR(GETDATE())
        AND R.bln = MONTH(GETDATE())
    ),
    0
  ) AS byrpokok,

  ISNULL(
    (
      SELECT SUM(ISNULL(R.byrmgn, 0))
      FROM TOFRS R
      WHERE
        R.nokontrak = F.nokontrak
        AND R.thn = YEAR(GETDATE())
        AND R.bln = MONTH(GETDATE())
    ),
    0
  ) AS byrbunga,

  (
    ISNULL(
      (
        SELECT SUM(ISNULL(R.tagmdl, 0))
        FROM TOFRS R
        WHERE
          R.nokontrak = F.nokontrak
          AND R.thn = YEAR(GETDATE())
          AND R.bln = MONTH(GETDATE())
      ),
      0
    )
    + ISNULL(
      (
        SELECT SUM(ISNULL(R.tagmgn, 0))
        FROM TOFRS R
        WHERE
          R.nokontrak = F.nokontrak
          AND R.thn = YEAR(GETDATE())
          AND R.bln = MONTH(GETDATE())
      ),
      0
    )
  ) AS total_target_bulan,

  (
    ISNULL(
      (
        SELECT SUM(ISNULL(R.byrmdl, 0))
        FROM TOFRS R
        WHERE
          R.nokontrak = F.nokontrak
          AND R.thn = YEAR(GETDATE())
          AND R.bln = MONTH(GETDATE())
      ),
      0
    )
    + ISNULL(
      (
        SELECT SUM(ISNULL(R.byrmgn, 0))
        FROM TOFRS R
        WHERE
          R.nokontrak = F.nokontrak
          AND R.thn = YEAR(GETDATE())
          AND R.bln = MONTH(GETDATE())
      ),
      0
    )
  ) AS total_bayar_bulan,

  ISNULL(
  (
      SELECT TOP (1)
          ISNULL(R.tagmdl,0)
          + ISNULL(R.tagmgn,0)
      FROM TOFRS R
      WHERE
          R.nokontrak = F.nokontrak
          AND R.stsbyr = ''
      ORDER BY
          R.tgltagih
  ),
  0
  ) AS angs_bulan,

  ISNULL(
    (
      SELECT SUM(
        ISNULL(R.tagmdl, 0)
        + ISNULL(R.tagmgn, 0)
        + ISNULL(R.tagdnd, 0)
      )
      FROM TOFRS R
      WHERE
        R.nokontrak = F.nokontrak
        AND LEFT(R.tgltagih, 6) = CONVERT(VARCHAR(6), GETDATE(), 112)
    ),
    0
  ) AS target_bulan,

  (F.osmdlc + F.osmgnc) AS sisa_tag,
  F.osmdlc AS total_os,
  F.HARITGKMDL,
  F.HARITGKMGN,

  CASE
    WHEN F.kdprd IN ('30', '31', '40', '41', '42', '43', '44', '45')
      THEN F.HARITGKMDL
    WHEN F.HARITGKMDL >= F.HARITGKMGN
      THEN F.HARITGKMDL
    ELSE F.HARITGKMGN
  END AS hari_tunggakan,

  F.colbaru

FROM TOFLMB F

LEFT JOIN mCIF C
  ON F.nocif = C.nocif

LEFT JOIN MCIFJOB J
  ON F.nocif = J.nocif

LEFT JOIN AO A
  ON F.kdaoh = A.kdao

LEFT JOIN SETUPLOAN S
  ON F.kdprd = S.kdprd

WHERE
  (
    @kdloc = 'ALL'
    OR F.kdloc = @kdloc
  )
  AND F.stsrec IN ('A', 'N')
  AND F.stsacc NOT IN ('W', 'C')
  AND F.ststrn = '*'
  AND F.pokpby NOT IN ('12', '30', '18')
  AND (
    @keyword = ''
    OR F.nama LIKE '%' + @keyword + '%'
    OR F.nokontrak LIKE '%' + @keyword + '%'
    OR C.noid LIKE '%' + @keyword + '%'
  )
  AND (
    @ao = ''
    OR F.kdaoh = @ao
  )
  AND (
    @kolek = ''
    OR F.colbaru = @kolek
  )
  AND (
    @hari = ''
    OR (
      @hari = '0-30'
      AND (
        CASE
          WHEN F.kdprd IN ('30', '31', '40', '41', '42', '43', '44', '45')
            THEN F.HARITGKMDL
          WHEN F.HARITGKMDL >= F.HARITGKMGN
            THEN F.HARITGKMDL
          ELSE F.HARITGKMGN
        END
      ) BETWEEN 0 AND 30
    )
  )
  AND (
    @tanggal = ''
    OR F.tgltagih = @tanggal
  )

  ${filterProduk}

ORDER BY
  hari_tunggakan DESC,
  F.colbaru DESC,
  F.nama;
                      `;

  const request = dbPool.request();

  request.input('kdloc', mssql.VarChar, kdloc);
  request.input('keyword', mssql.VarChar, keyword || '');
  request.input('ao', mssql.VarChar, ao || '');
  request.input('kolek', mssql.VarChar, kolek || '');
  request.input('hari', mssql.VarChar, hari || '');
  request.input('tanggal', mssql.VarChar, tanggal || '');
  // request.input('produk', mssql.VarChar, produk || '');

  //   console.log('typeof kdloc =', typeof kdloc, kdloc);
  //   console.log('typeof nama =', typeof nama, nama);
  //   console.log('typeof ao =', typeof ao, ao);
  //   console.log('typeof kolek =', typeof kolek, kolek);
  //   console.log('typeof hari =', typeof hari, hari);
  //   console.log('typeof tanggal =', typeof tanggal, tanggal);
  // console.log(SQLQuery);

  return request.query(SQLQuery);
};

const getHeaderTagihan = async (nokontrak) => {
  const SQLQuery = `
    SELECT
      F.nokontrak,
      F.nama,
      C.noid,
      F.osmdlc,
      F.osmgnc,
      F.angsmdl,
      F.angsmgn,
      F.kdprd,
      F.colbaru,
      F.tgleff,
      F.tglexp,
      C.alamat,
      C.hp,
      A.nmao
    FROM TOFLMB F
    LEFT JOIN mCIF C
      ON F.nocif=C.nocif
    LEFT JOIN AO A
      ON F.kdaoh=A.kdao
    WHERE
      F.nokontrak=@nokontrak
  `;

  const request = dbPool.request();

  request.input('nokontrak', mssql.VarChar, nokontrak);

  return request.query(SQLQuery);
};

const getDetailTagihan = async (nokontrak) => {
  const SQLQuery = `
    SELECT
      tgl,
      bln,
      thn,
      tagmdl,
      tagmgn,
      tagdnd,
      os,
      byrmdl,
      byrmgn,
      byrdnd,
      tglbyrmdl,
      tglbyrmgn,
      tglbyrdnd,
      stsbyr,
      tgltagih,
      hari,
      ratiobh
    FROM TOFRS
    WHERE
      nokontrak=@nokontrak
      AND tgltagih<='99999999'
    ORDER BY tgltagih
  `;

  const request = dbPool.request();

  request.input('nokontrak', mssql.VarChar, nokontrak);

  return request.query(SQLQuery);
};

const getServerDate = async () => {
  const request = dbPool.request();

  return request.query(`
    SELECT
    GETDATE() AS serverDate,
    FORMAT(GETDATE(),'MMMM yyyy','id-ID') AS periode;
  `);
};

module.exports = {
  getTunggakan,
  getHeaderTagihan,
  getDetailTagihan,
  getServerDate
};
