const express = require('express');
const db = require('../database/db');
const { requireAuth, requireRole } = require('../middleware/auth');
const QRCode = require('qrcode');
const router = express.Router();

router.post('/submit', requireAuth, (req, res) => {
  const { activity_id, title, description } = req.body;
  if (!activity_id || !title) return res.status(400).json({ error: '请填写必要字段' });

  const activity = db.get('SELECT * FROM activities WHERE id = ?', [activity_id]);
  if (!activity) return res.status(404).json({ error: '活动不存在' });

  db.run('INSERT INTO service_proofs (activity_id, user_id, title, description, file_path, status) VALUES (?,?,?,?,?,?)',
    [activity_id, req.session.userId, title, description, null, 'pending']);

  res.redirect('/activities/' + activity_id);
});

router.get('/:id/qrcode', requireAuth, async (req, res) => {
  try {
    const proof = db.get(`
      SELECT sp.*, a.title as activity_title, u.name as user_name
      FROM service_proofs sp
      JOIN activities a ON sp.activity_id = a.id
      JOIN users u ON sp.user_id = u.id
      WHERE sp.id = ?
    `, [req.params.id]);

    if (!proof) return res.status(404).send('证明不存在');

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const verifyUrl = `${baseUrl}/proofs/verify/${proof.id}`;

    const qrSvg = await QRCode.toString(verifyUrl, {
      type: 'svg',
      width: 300,
      margin: 2,
      color: { dark: '#0d6efd', light: '#ffffff' }
    });

    res.type('image/svg+xml');
    res.send(qrSvg);
  } catch (err) {
    console.error('QR generation error:', err);
    res.status(500).send('生成二维码失败');
  }
});

router.get('/verify/:id', requireAuth, (req, res) => {
  const proof = db.get(`
    SELECT sp.*, a.title as activity_title, a.type, a.start_time, a.end_time,
           u.name as user_name, u.student_id, u.class
    FROM service_proofs sp
    JOIN activities a ON sp.activity_id = a.id
    JOIN users u ON sp.user_id = u.id
    WHERE sp.id = ?
  `, [req.params.id]);

  if (!proof) return res.status(404).render('error', { message: '证明不存在或已失效', error: {} });

  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const verifyUrl = `${baseUrl}/proofs/verify/${proof.id}`;

  res.render('proofs/verify', { proof, verifyUrl });
});

router.get('/', requireAuth, (req, res) => {
  const userId = req.session.userId;
  const role = req.session.role;

  let proofs;
  if (role === 'student') {
    proofs = db.query(`
      SELECT sp.*, a.title as activity_title
      FROM service_proofs sp
      JOIN activities a ON sp.activity_id = a.id
      WHERE sp.user_id = ?
      ORDER BY sp.created_at DESC
    `, [userId]);
  } else {
    proofs = db.query(`
      SELECT sp.*, a.title as activity_title, u.name as user_name
      FROM service_proofs sp
      JOIN activities a ON sp.activity_id = a.id
      JOIN users u ON sp.user_id = u.id
      ORDER BY sp.created_at DESC
    `);
  }
  res.render('proofs/list', { proofs });
});

router.post('/:id/review', requireRole('admin', 'teacher'), (req, res) => {
  const { status, review_comment } = req.body;
  db.run('UPDATE service_proofs SET status=?, reviewer_id=?, review_comment=?, reviewed_at=CURRENT_TIMESTAMP WHERE id=?',
    [status, req.session.userId, review_comment || null, req.params.id]);
  res.redirect('/proofs');
});

router.get('/export/:id', requireAuth, async (req, res) => {
  const proof = db.get(`
    SELECT sp.*, a.title as activity_title, a.type, a.start_time, a.end_time, a.location, a.hours_per_session,
           u.name as user_name, u.student_id, u.class
    FROM service_proofs sp
    JOIN activities a ON sp.activity_id = a.id
    JOIN users u ON sp.user_id = u.id
    WHERE sp.id = ?
  `, [req.params.id]);

  if (!proof) return res.status(404).render('error', { message: '证明不存在', error: {} });
  if (req.session.role === 'student' && proof.user_id !== req.session.userId) {
    return res.status(403).render('error', { message: '无权访问', error: {} });
  }

  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const verifyUrl = `${baseUrl}/proofs/verify/${proof.id}`;
  const qrSvg = await QRCode.toString(verifyUrl, { type: 'svg', width: 200, margin: 2, color: { dark: '#0d6efd', light: '#ffffff' } });

  res.render('proofs/export', { proof, verifyUrl, qrSvg });
});

router.get('/export/activity/:activityId', requireRole('admin', 'teacher'), async (req, res) => {
  const activity = db.get('SELECT * FROM activities WHERE id = ?', [req.params.activityId]);
  if (!activity) return res.status(404).render('error', { message: '活动不存在', error: {} });

  const proofs = db.query(`
    SELECT sp.*, u.name as user_name, u.student_id, u.class
    FROM service_proofs sp
    JOIN users u ON sp.user_id = u.id
    WHERE sp.activity_id = ?
    ORDER BY sp.status, sp.created_at
  `, [req.params.activityId]);

  res.render('proofs/export-activity', { activity, proofs });
});

router.get('/export/my/all', requireAuth, async (req, res) => {
  const user = db.get('SELECT id, name, student_id, class, username FROM users WHERE id = ?', [req.session.userId]);
  const proofs = db.query(`
    SELECT sp.*, a.title as activity_title, a.type, a.start_time, a.end_time
    FROM service_proofs sp
    JOIN activities a ON sp.activity_id = a.id
    WHERE sp.user_id = ?
    ORDER BY sp.created_at DESC
  `, [req.session.userId]);

  res.render('proofs/export-all', { user, proofs });
});

module.exports = router;
