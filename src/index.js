const path = require('node:path');
const envPath = path.resolve(__dirname, '..', '.env');
const envResult = require('dotenv').config({ path: envPath });

const snapshotDatabase = process.env.DB_NAME_TEMP?.trim();
if (!snapshotDatabase || snapshotDatabase.toUpperCase() === 'XXX') {
  const fileSnapshotDatabase = envResult.parsed?.DB_NAME_TEMP?.trim();
  if (fileSnapshotDatabase && fileSnapshotDatabase.toUpperCase() !== 'XXX') {
    console.warn('DB_NAME_TEMP dari environment proses menimpa konfigurasi .env backend.');
  } else {
    console.warn('DB_NAME_TEMP belum dikonfigurasi. File .env backend:', envPath);
  }
} else {
  console.log('DB_NAME_TEMP sudah dibaca oleh backend.');
}
const PORT = process.env.PORT || 5000;
const express = require('express');
const compression = require('compression');
const cors = require('cors');
const https = require('https');
const fs = require('fs');

const usersRouters = require('./routes/users');
const collsRouters = require('./routes/colls');
const customersRouters = require('./routes/customers');
const blastsRouters = require('./routes/blasts');
const middlewareLogRequest = require('./middleware/logs');
const upload = require('./middleware/multer');
const crRouter = require('./routes/cashratio');
const sertifRouter = require('./routes/sertifs');
const rbbRouter = require('./routes/rbbs');
// const tunggakanPusatRouter = require('./routes/tunggakanPusat');
const tunggakanRouter = require('./routes/tunggakan');
const dashboardRoutes = require('./routes/dashboard');
const listungRoutes = require('./routes/listung');

const app = express();
app.use(compression());

app.use(express.urlencoded({ extended: true }));
app.use(
  cors({
    origin: '*',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true,
    allowedHeaders: 'Content-Type,Authorization'
  })
);

app.use(middlewareLogRequest);
app.use('/listung/settlements', express.json({ limit: '5mb' }));
app.use(express.json());
app.use('/assets', express.static('public/images'));
app.use('/users', usersRouters);
app.use('/colls', collsRouters);
app.use('/customers', customersRouters);
app.use('/blasts', blastsRouters);
app.use('/cashratio', crRouter);
app.use('/sertifs', sertifRouter);
app.use('/rbb', rbbRouter);
// app.use('/tunggakanPusat', tunggakanPusatRouter);
app.use('/tunggakan', tunggakanRouter);
app.use('/dashboard', dashboardRoutes);
app.use('/listung', listungRoutes);
app.use(compression());

app.post('/upload', upload.single('photo'), (req, res) => {
  res.json({
    message: 'Upload berhasil'
  });
});

app.use((err, req, res, next) => {
  res.json({
    message: err.message
  });
});

const httpsEnabled = process.env.HTTPS_ENABLED === 'true';
const server = httpsEnabled
  ? https.createServer({
    key: fs.readFileSync(path.resolve(__dirname, '..', 'key.pem')),
    cert: fs.readFileSync(path.resolve(__dirname, '..', 'combined.pem'))
  }, app)
  : app;

server.listen(PORT, () => {
  console.log(`Server listening on port ${PORT} (${httpsEnabled ? 'HTTPS' : 'HTTP'})`);
});
