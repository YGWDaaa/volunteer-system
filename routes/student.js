const express = require('express');
const db = require('../database/db');
const { requireAuth } = require('../middleware/auth');
const router = express.Router();

router.get('/dashboard', requireAuth, (req, res) => {
  if (req.session.role !== 'student') return res.redirect('/admin/dashboard');

  const stats = db.get(`
    SELECT
      COALESCE(SUM(CASE WHEN sh.status='approved' THEN sh.hours ELSE 0 END), 0) as total_approved,
      COUNT(CASE WHEN sh.status='approved' THEN 1 END) as completed_count,
      COALESCE(SUM(CASE WHEN sh.status='pending' THEN sh.hours ELSE 0 END), 0) as pending_count
    FROM service_hours sh WHERE sh.user_id = ?
  `, [req.session.userId]);

  const activities = db.query(`
    SELECT a.id, a.title, a.type, a.start_time,
           c.status as checkin_status,
           sh.status as hour_status, sh.hours
    FROM registrations r
    JOIN activities a ON r.activity_id = a.id
    LEFT JOIN check_ins c ON c.activity_id = a.id AND c.user_id = r.user_id
    LEFT JOIN service_hours sh ON sh.activity_id = a.id AND sh.user_id = r.user_id
    WHERE r.user_id = ? AND r.status != 'cancelled'
    ORDER BY a.start_time DESC
    LIMIT 10
  `, [req.session.userId]);

  res.render('student/dashboard', { stats, activities });
});

module.exports = router;
