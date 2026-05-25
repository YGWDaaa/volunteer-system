const express = require('express');
const db = require('../database/db');
const { requireAuth, requireRole } = require('../middleware/auth');
const router = express.Router();

router.post('/submit', requireAuth, (req, res) => {
  const { activity_id, hours } = req.body;
  if (!activity_id || !hours) return res.status(400).json({ error: '参数不完整' });

  const activity = db.get('SELECT * FROM activities WHERE id = ?', [activity_id]);
  if (!activity) return res.status(404).json({ error: '活动不存在' });

  const existing = db.get('SELECT * FROM service_hours WHERE user_id = ? AND activity_id = ?', [req.session.userId, activity_id]);
  if (existing) return res.status(400).json({ error: '已提交过时长申请' });

  db.run('INSERT INTO service_hours (user_id, activity_id, hours, status) VALUES (?,?,?,?)',
    [req.session.userId, activity_id, parseFloat(hours), 'pending']);

  res.redirect('/activities/' + activity_id);
});

router.get('/review', requireRole('admin', 'teacher'), (req, res) => {
  const status = req.query.status || 'pending';
  const hoursList = db.query(`
    SELECT sh.*, a.title as activity_title, u.name as user_name, u.student_id
    FROM service_hours sh
    JOIN activities a ON sh.activity_id = a.id
    JOIN users u ON sh.user_id = u.id
    WHERE sh.status = ?
    ORDER BY sh.created_at DESC
  `, [status]);

  res.render('admin/review-hours', { hoursList, currentStatus: status });
});

router.post('/:id/review', requireRole('admin', 'teacher'), (req, res) => {
  const { status, review_comment, hours } = req.body;
  const hourRecord = db.get('SELECT * FROM service_hours WHERE id = ?', [req.params.id]);
  if (!hourRecord) return res.status(404).json({ error: '记录不存在' });

  const finalHours = hours ? parseFloat(hours) : hourRecord.hours;

  db.run('UPDATE service_hours SET status=?, hours=?, reviewer_id=?, review_comment=?, reviewed_at=CURRENT_TIMESTAMP WHERE id=?',
    [status, finalHours, req.session.userId, review_comment || null, req.params.id]);

  res.redirect('/hours/review');
});

router.get('/my', requireAuth, (req, res) => {
  const hoursList = db.query(`
    SELECT sh.*, a.title as activity_title, a.type
    FROM service_hours sh
    JOIN activities a ON sh.activity_id = a.id
    WHERE sh.user_id = ?
    ORDER BY sh.created_at DESC
  `, [req.session.userId]);

  const stats = db.get(`
    SELECT COALESCE(SUM(CASE WHEN status='approved' THEN hours ELSE 0 END), 0) as total_approved,
           COALESCE(SUM(CASE WHEN status='pending' THEN hours ELSE 0 END), 0) as total_pending,
           COUNT(CASE WHEN status='approved' THEN 1 END) as approved_count,
           COUNT(*) as total
    FROM service_hours WHERE user_id = ?
  `, [req.session.userId]);

  res.render('student/my-hours', { hoursList, stats });
});

module.exports = router;
