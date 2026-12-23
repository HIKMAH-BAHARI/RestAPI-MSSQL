const jwt = require('jsonwebtoken');

const adminEmails = ['hikbahari1993@gmail.com', 'itdev@hikmahbahari.com'];

function getUserRole(email) {
  return typeof email === 'string' && adminEmails.includes(email.trim().toLowerCase())
    ? 'admin'
    : 'user';
}

function getListungSecret() {
  const secret = process.env.LISTUNG_SECRET_KEY;
  return secret && Buffer.byteLength(secret) >= 32 && secret !== process.env.SECRET_KEY
    ? secret
    : null;
}

function createListungUploadToken(user) {
  const secret = getListungSecret();
  if (!secret || getUserRole(user.email) !== 'admin') return undefined;
  return jwt.sign({ id: user.id, email: user.email }, secret, {
    algorithm: 'HS256', audience: 'listung-upload', expiresIn: '1h'
  });
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin' || getUserRole(req.user.email) !== 'admin') {
    return res.status(403).json({ message: 'Hanya admin yang dapat mengunggah data.' });
  }
  const secret = getListungSecret();
  if (!secret) {
    return res.status(503).json({ message: 'Konfigurasi keamanan admin belum siap. Hubungi administrator.' });
  }
  try {
    const uploadUser = jwt.verify(req.user.listungUploadToken, secret, {
      algorithms: ['HS256'], audience: 'listung-upload'
    });
    if (uploadUser.id !== req.user.id || uploadUser.email !== req.user.email) {
      return res.status(403).json({ message: 'Akses upload tidak valid. Silakan login ulang.' });
    }
  } catch (error) {
    return res.status(403).json({ message: 'Akses upload tidak valid. Silakan login ulang.' });
  }
  return next();
}

module.exports = { getUserRole, createListungUploadToken, requireAdmin };
