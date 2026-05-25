function requireAuth(req, res, next) {
  if (!req.session.userId) {
    return res.redirect('/auth/login');
  }
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.session.userId) {
      return res.redirect('/auth/login');
    }
    if (!roles.includes(req.session.role)) {
      return res.status(403).render('error', { message: '无权限访问该页面', error: {} });
    }
    next();
  };
}

function loadUser(req, res, next) {
  if (req.session.userId) {
    const db = require('../database/db');
    const user = db.get('SELECT id, username, name, role, student_id, class FROM users WHERE id = ?', [req.session.userId]);
    res.locals.currentUser = user || null;
  } else {
    res.locals.currentUser = null;
  }
  next();
}

module.exports = { requireAuth, requireRole, loadUser };
