const express = require('express');
const db = require('../database/db');
const { requireRole } = require('../middleware/auth');
const router = express.Router();

router.get('/dashboard', requireRole('admin', 'teacher'), (req, res) => {
  const activityStats = db.get(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN status='open' THEN 1 ELSE 0 END) as open_count,
      SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) as completed_count,
      SUM(CASE WHEN status='draft' THEN 1 ELSE 0 END) as draft_count
    FROM activities
  `);

  const userStats = db.get(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN role='student' THEN 1 ELSE 0 END) as student_count,
      SUM(CASE WHEN role='teacher' THEN 1 ELSE 0 END) as teacher_count
    FROM users
  `);

  const hourStats = db.get(`
    SELECT
      COALESCE(SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END), 0) as pending_review,
      COALESCE(SUM(CASE WHEN status='approved' THEN hours ELSE 0 END), 0) as total_approved_hours
    FROM service_hours
  `);

  const recentActivities = db.query(`
    SELECT a.*, u.name as organizer_name
    FROM activities a JOIN users u ON a.organizer_id = u.id
    ORDER BY a.created_at DESC LIMIT 5
  `);

  const pendingReviews = db.query(`
    SELECT sh.id, sh.hours, sh.created_at, a.title as activity_title, u.name as user_name
    FROM service_hours sh
    JOIN activities a ON sh.activity_id = a.id
    JOIN users u ON sh.user_id = u.id
    WHERE sh.status = 'pending'
    ORDER BY sh.created_at DESC LIMIT 5
  `);

  res.render('admin/dashboard', { activityStats, userStats, hourStats, recentActivities, pendingReviews });
});

router.get('/users', requireRole('admin'), (req, res) => {
  const role = req.query.role || '';
  let where = '1=1';
  let params = [];
  if (role) { where += ' AND role = ?'; params.push(role); }
  const users = db.query(`SELECT id, username, name, role, student_id, class, phone, email, created_at FROM users WHERE ${where} ORDER BY created_at DESC`, params);
  res.render('admin/manage-users', { users, currentRole: role });
});

router.post('/users/create', requireRole('admin'), (req, res) => {
  const { username, password, name, role, student_id, class: cls } = req.body;
  const bcrypt = require('bcryptjs');
  const hashed = bcrypt.hashSync(password || '123456', 10);
  db.run('INSERT INTO users (username, password, name, role, student_id, class) VALUES (?,?,?,?,?,?)',
    [username, hashed, name, role, student_id || null, cls || null]);
  res.redirect('/admin/users');
});

router.post('/users/:id/delete', requireRole('admin'), (req, res) => {
  db.run('DELETE FROM users WHERE id = ? AND role != ?', [req.params.id, 'admin']);
  res.redirect('/admin/users');
});

router.get('/statistics', requireRole('admin', 'teacher'), (req, res) => {
  const totalStudents = db.get("SELECT COUNT(*) as count FROM users WHERE role='student'");
  const totalActivities = db.get('SELECT COUNT(*) as count FROM activities');
  const totalApprovedHours = db.get("SELECT COALESCE(SUM(hours),0) as total FROM service_hours WHERE status='approved'");

  const topActivities = db.query(`
    SELECT a.title, COUNT(r.id) as reg_count, a.max_participants, a.current_participants
    FROM activities a
    LEFT JOIN registrations r ON r.activity_id = a.id AND r.status='approved'
    GROUP BY a.id
    ORDER BY reg_count DESC LIMIT 10
  `);

  const monthlyTrend = db.query(`
    SELECT strftime('%Y-%m', a.created_at) as month, COUNT(*) as count
    FROM activities a
    GROUP BY strftime('%Y-%m', a.created_at)
    ORDER BY month DESC LIMIT 12
  `);

  const typeDistribution = db.query(`
    SELECT type, COUNT(*) as count, COALESCE(SUM(hours_per_session),0) as total_hours
    FROM activities
    GROUP BY type
  `);

  res.render('admin/statistics', { totalStudents, totalActivities, totalApprovedHours, topActivities, monthlyTrend, typeDistribution });
});

module.exports = router;
