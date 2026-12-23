# restAPI

//search informasi debitur
post '/customers'

//get debitur coll 2
get '/colls'

// /users belum digunankan
use '/users'

## Penyimpanan Monitoring Pembiayaan di MySQL

Database MySQL ini khusus untuk LISTUNG dan List Pelunasan. Koneksi SQL Server
yang menggunakan `DB_NAME`, `DB_NAME_TEMP`, dan `DB_NAME2` tetap mengikuti konfigurasi sebelumnya.

### Persiapan cPanel Rumahweb

1. Buat database MySQL dan user khusus, lalu berikan hak akses pada database tersebut.
2. Minta Rumahweb mengaktifkan Remote MySQL jika belum tersedia pada paket hosting.
   Tambahkan IP publik server backend SSH. Tambahkan IP publik laptop jika migrasi dijalankan dari laptop.
3. Siapkan hostname MySQL, port, nama database lengkap, username, password, dan CA TLS jika diperlukan.
   Gunakan koneksi TLS terverifikasi atau SSH tunnel. Jangan memasukkan password database ke konfigurasi frontend.

### Konfigurasi backend

Jalankan `npm install` setelah mengambil versi backend terbaru. Tambahkan konfigurasi berikut ke `.env` backend:

```env
LISTUNG_STORAGE_MODE=files
LISTUNG_MYSQL_HOST=hostname-server-mysql
LISTUNG_MYSQL_PORT=3306
LISTUNG_MYSQL_DATABASE=namaakun_listung
LISTUNG_MYSQL_USER=namaakun_listunguser
LISTUNG_MYSQL_PASSWORD=password-database
LISTUNG_MYSQL_SSL=true
# LISTUNG_MYSQL_CA=/path/to/mysql-ca.pem
```

Jika memakai SSH tunnel, host dapat berupa `127.0.0.1` dan port dapat disesuaikan
dengan port lokal tunnel. Atur `LISTUNG_MYSQL_SSL=false` hanya bila koneksi tersebut
berjalan di localhost melalui tunnel terenkripsi atau server MySQL lokal.

### Deployment dengan upload ulang

Jika akan mengunggah ulang LISTUNG dan List Pelunasan, migrasi riwayat tidak diperlukan.
Di server SSH, isi konfigurasi MySQL pada `.env` dan jalankan dari folder backend:

```bash
npm ci
npm run listung:migrate -- --schema-only
```

Perintah `--schema-only` hanya menyiapkan tabel MySQL. Setelah berhasil, ubah
`LISTUNG_STORAGE_MODE=mysql` di `.env` server SSH dan restart proses backend:

```bash
sudo pm2 restart apibahari --update-env
sudo pm2 logs apibahari --lines 50 --nostream
```

Pastikan akun admin `hikbahari1993@gmail.com` dan `itdev@hikmahbahari.com` tersedia. Pertahankan `SECRET_KEY` untuk
autentikasi yang sudah ada, lalu isi `LISTUNG_SECRET_KEY` dengan secret acak terpisah minimal
32 byte. Admin harus login ulang setelah konfigurasi ini aktif. Backend produksi menggunakan
HTTPS dengan sertifikat `key.pem` dan `combined.pem`.
Setelah frontend terbaru tersedia, login sebagai admin dan upload LISTUNG awal bulan,
LISTUNG harian, serta List Pelunasan sesuai tanggal laporan.

### Migrasi riwayat lama (opsional)

Hentikan proses upload selama migrasi agar arsip sumber tidak berubah. Dari folder backend yang
memiliki folder `data/listung` lama, jalankan:

```bash
npm run listung:migrate -- --dry-run
npm run listung:migrate
```

Perintah migrasi membuat tabel yang dibutuhkan dan menyalin arsip Excel, ringkasan LISTUNG,
data saldo nasabah, dan riwayat pelunasan. Jika ingin membuat tabel saja, gunakan
`npm run listung:migrate -- --schema-only` atau impor `sql/listung-mysql.sql` melalui phpMyAdmin.

Jika isi MySQL sudah sama, data dilewati. Jika terdapat konflik, data yang sudah ada di MySQL
dipertahankan dan konflik dilaporkan. Pastikan tidak ada gagal atau konflik yang belum diperiksa.
Jika folder sumber berbeda, tentukan `LISTUNG_STORAGE_DIR` pada `.env` sebelum migrasi.

Setelah migrasi berhasil, ubah `LISTUNG_STORAGE_MODE=mysql` di `.env` backend SSH, restart
backend, dan deploy build frontend terbaru. Simpan folder lama sebagai cadangan.
File upload baru akan disimpan di MySQL setelah mode tersebut diaktifkan. Mode `files` tetap
tersedia untuk pengujian lokal; mengganti mode setelah ada upload baru di MySQL akan
membuat aplikasi menggunakan riwayat file lokal yang belum mencakup upload MySQL tersebut.
