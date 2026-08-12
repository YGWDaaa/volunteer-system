const express = require('express');
const db = require('../database/db');
const { requireAuth } = require('../middleware/auth');
const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const userId = req.params.userId || req.session.userId;

  const profile = db.get('SELECT id, username, name, student_id, class, phone, email, created_at FROM users WHERE id = ?', [userId]);
  if (!profile) return res.status(404).render('error', { message: '用户不存在', error: {} });

  const stats = db.get(`
    SELECT
      COALESCE(SUM(CASE WHEN sh.status='approved' THEN sh.hours ELSE 0 END), 0) as total_hours,
      COUNT(DISTINCT CASE WHEN sh.status='approved' THEN sh.activity_id END) as completed_activities,
      COUNT(DISTINCT r.id) as total_registrations,
      COUNT(DISTINCT CASE WHEN r.status='approved' THEN r.activity_id END) as approved_registrations
    FROM users u
    LEFT JOIN registrations r ON r.user_id = u.id
    LEFT JOIN service_hours sh ON sh.activity_id = r.activity_id AND sh.user_id = r.user_id AND sh.status='approved'
    WHERE u.id = ?
  `, [userId]);

  const activities = db.query(`
    SELECT a.id, a.title, a.type, a.start_time, a.end_time, a.location,
           sh.hours, sh.status as hour_status, sh.reviewed_at,
           c.status as checkin_status,
           e.rating, e.comment as evaluation_comment
    FROM registrations r
    JOIN activities a ON r.activity_id = a.id
    LEFT JOIN service_hours sh ON sh.activity_id = a.id AND sh.user_id = r.user_id
    LEFT JOIN check_ins c ON c.activity_id = a.id AND c.user_id = r.user_id
    LEFT JOIN evaluations e ON e.activity_id = a.id AND e.user_id = r.user_id
    WHERE r.user_id = ? AND r.status = 'approved'
    ORDER BY a.start_time DESC
  `, [userId]);

  const monthlyStats = db.query(`
    SELECT strftime('%Y-%m', a.end_time) as month,
           COUNT(DISTINCT a.id) as activity_count,
           COALESCE(SUM(sh.hours), 0) as total_hours
    FROM registrations r
    JOIN activities a ON r.activity_id = a.id
    LEFT JOIN service_hours sh ON sh.activity_id = a.id AND sh.user_id = r.user_id AND sh.status='approved'
    WHERE r.user_id = ? AND r.status = 'approved'
    GROUP BY strftime('%Y-%m', a.end_time)
    ORDER BY month DESC
    LIMIT 12
  `, [userId]);

  const typeStats = db.query(`
    SELECT a.type,
           COUNT(DISTINCT a.id) as count,
           COALESCE(SUM(sh.hours), 0) as total_hours
    FROM registrations r
    JOIN activities a ON r.activity_id = a.id
    LEFT JOIN service_hours sh ON sh.activity_id = a.id AND sh.user_id = r.user_id AND sh.status='approved'
    WHERE r.user_id = ? AND r.status = 'approved'
    GROUP BY a.type
  `, [userId]);

  res.render('student/archive', { profile, stats, activities, monthlyStats, typeStats });
});

router.get('/leaderboard', requireAuth, (req, res) => {
  const type = req.query.type || '';
  const limit = parseInt(req.query.limit) || 20;

  let where = "WHERE sh.status='approved'";
  let params = [];
  if (type) { where += ' AND a.type = ?'; params.push(type); }

  const leaderboard = db.query(`
    SELECT u.id, u.name, u.student_id, u.class,
           COUNT(DISTINCT sh.activity_id) as activity_count,
           COALESCE(SUM(sh.hours), 0) as total_hours
    FROM users u
    JOIN service_hours sh ON sh.user_id = u.id ${where}
    GROUP BY u.id
    ORDER BY total_hours DESC
    LIMIT ?
  `, [...params, limit]);

  const activityTypes = db.query('SELECT DISTINCT type FROM activities');

  res.render('student/leaderboard', { leaderboard, activityTypes, currentType: type });
});

module.exports = router;
