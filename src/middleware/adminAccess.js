function getUserRole(email) {
  const adminEmails = (process.env.ADMIN_EMAILS || 'hikbahari1993@gmail.com')
    .split(',')
    .map(value => value.trim().toLowerCase());
  return typeof email === 'string' && adminEmails.includes(email.trim().toLowerCase())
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
