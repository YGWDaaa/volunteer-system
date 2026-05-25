const express = require('express');
const db = require('../database/db');
const { requireAuth, requireRole } = require('../middleware/auth');
const router = express.Router();

function generateCertNo(activityId, userId) {
  const ts = Date.now().toString(36).toUpperCase();
  return `VS-${String(activityId).padStart(4,'0')}-${String(userId).padStart(4,'0')}-${ts}`;
}

router.post('/generate/:activityId', requireAuth, (req, res) => {
  const { activityId } = req.params;
  const userId = req.session.userId;

  const existing = db.get('SELECT * FROM certificates WHERE user_id = ? AND activity_id = ?', [userId, activityId]);
  if (existing) return res.redirect('/certificates/' + existing.id);

  const hourRecord = db.get("SELECT * FROM service_hours WHERE user_id = ? AND activity_id = ? AND status = 'approved'", [userId, activityId]);
  if (!hourRecord) return res.status(400).render('error', { message: '服务时长未认证，无法生成证书', error: {} });

  const certNo = generateCertNo(parseInt(activityId), userId);
  db.run('INSERT INTO certificates (user_id, activity_id, certificate_no) VALUES (?,?,?)', [userId, activityId, certNo]);

  const cert = db.get('SELECT * FROM certificates WHERE user_id = ? AND activity_id = ?', [userId, activityId]);
  res.redirect('/certificates/' + cert.id);
});

router.post('/issue/:activityId/:userId', requireRole('admin', 'teacher'), (req, res) => {
  const { activityId, userId } = req.params;

  const existing = db.get('SELECT * FROM certificates WHERE user_id = ? AND activity_id = ?', [userId, activityId]);
  if (existing) return res.redirect('/certificates/' + existing.id);

  const hourRecord = db.get("SELECT * FROM service_hours WHERE user_id = ? AND activity_id = ? AND status = 'approved'", [userId, activityId]);
  if (!hourRecord) return res.status(400).render('error', { message: '该学生服务时长未认证', error: {} });

  const certNo = generateCertNo(parseInt(activityId), parseInt(userId));
  db.run('INSERT INTO certificates (user_id, activity_id, certificate_no) VALUES (?,?,?)', [userId, activityId, certNo]);

  const cert = db.get('SELECT * FROM certificates WHERE user_id = ? AND activity_id = ?', [userId, activityId]);
  res.redirect('/certificates/' + cert.id);
});

router.get('/', requireAuth, (req, res) => {
  const userId = req.session.userId;
  const role = req.session.role;

  let certs;
  if (role === 'student') {
    certs = db.query(`
      SELECT c.*, a.title as activity_title, a.type, a.hours_per_session
      FROM certificates c
      JOIN activities a ON c.activity_id = a.id
      WHERE c.user_id = ?
      ORDER BY c.issued_at DESC
    `, [userId]);
  } else {
    certs = db.query(`
      SELECT c.*, a.title as activity_title, u.name as user_name
      FROM certificates c
      JOIN activities a ON c.activity_id = a.id
      JOIN users u ON c.user_id = u.id
      ORDER BY c.issued_at DESC
    `);
  }

  res.render('certificates/list', { certificates: certs });
});

router.get('/:id', requireAuth, (req, res) => {
  const cert = db.get(`
    SELECT c.*, a.title as activity_title, a.type, a.start_time, a.end_time, a.hours_per_session, a.location,
           u.name as user_name, u.student_id, u.class,
           COALESCE(sh.hours, a.hours_per_session) as service_hours
    FROM certificates c
    JOIN activities a ON c.activity_id = a.id
    JOIN users u ON c.user_id = u.id
    LEFT JOIN service_hours sh ON sh.activity_id = c.activity_id AND sh.user_id = c.user_id AND sh.status='approved'
    WHERE c.id = ?
  `, [req.params.id]);

  if (!cert) return res.status(404).render('error', { message: '证书不存在', error: {} });

  if (req.session.role === 'student' && cert.user_id !== req.session.userId) {
    return res.status(403).render('error', { message: '无权访问此证书', error: {} });
  }

  res.render('certificates/view', { cert });
});

module.exports = router;
