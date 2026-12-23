function getUserRole(email) {
  return typeof email === 'string' && email.trim().toLowerCase() === 'hikbahari1993@gmail.com'
    ? 'admin'
    : 'user';
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin' || getUserRole(req.user.email) !== 'admin') {
    return res.status(403).json({ message: 'Hanya admin yang dapat mengunggah data.' });
  }
  if (!process.env.SECRET_KEY || Buffer.byteLength(process.env.SECRET_KEY) < 32) {
    return res.status(503).json({ message: 'Konfigurasi keamanan admin belum siap. Hubungi administrator.' });
  }
  return next();
}

module.exports = { getUserRole, requireAdmin };
