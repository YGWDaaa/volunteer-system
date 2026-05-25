const express = require('express');
const db = require('../database/db');
const { requireAuth, requireRole } = require('../middleware/auth');
const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = 10;
  const offset = (page - 1) * limit;
  const type = req.query.type || '';
  const status = req.query.status || '';
  const search = req.query.search || '';

  let where = ['1=1'];
  let params = [];
  if (type) { where.push('a.type = ?'); params.push(type); }
  if (status) { where.push('a.status = ?'); params.push(status); }
  if (search) { where.push('(a.title LIKE ? OR a.description LIKE ?)'); params.push(`%${search}%`, `%${search}%`); }

  const whereClause = where.join(' AND ');
  const countResult = db.get(`SELECT COUNT(*) as total FROM activities a WHERE ${whereClause}`, params);
  const total = countResult.total;
  const totalPages = Math.ceil(total / limit);

  const activities = db.query(`
    SELECT a.*, u.name as organizer_name
    FROM activities a
    JOIN users u ON a.organizer_id = u.id
    WHERE ${whereClause}
    ORDER BY a.created_at DESC
    LIMIT ? OFFSET ?
  `, [...params, limit, offset]);

  res.render('activities/list', {
    activities,
    currentPage: page,
    totalPages,
    total,
    type,
    status,
    search
  });
});

router.get('/create', requireRole('admin', 'teacher'), (req, res) => {
  res.render('activities/create', { activity: null, error: null });
});

router.post('/create', requireRole('admin', 'teacher'), (req, res) => {
  const { title, description, type, location, start_time, end_time, max_participants, hours_per_session } = req.body;
  if (!title || !start_time || !end_time) {
    return res.render('activities/create', { activity: req.body, error: '请填写必要字段（标题、开始时间、结束时间）' });
  }
  db.run(`INSERT INTO activities (title, description, type, location, start_time, end_time, max_participants, hours_per_session, status, organizer_id)
    VALUES (?,?,?,?,?,?,?,?,'open',?)`,
    [title, description, type || 'volunteer', location, start_time, end_time, parseInt(max_participants) || 0, parseFloat(hours_per_session) || 0, req.session.userId]);
  res.redirect('/activities');
});

router.get('/:id/edit', requireRole('admin', 'teacher'), (req, res) => {
  const activity = db.get('SELECT * FROM activities WHERE id = ?', [req.params.id]);
  if (!activity) return res.status(404).render('error', { message: '活动不存在', error: {} });
  res.render('activities/edit', { activity, error: null });
});

router.post('/:id/edit', requireRole('admin', 'teacher'), (req, res) => {
  const { title, description, type, location, start_time, end_time, max_participants, hours_per_session, status } = req.body;
  const activity = db.get('SELECT * FROM activities WHERE id = ?', [req.params.id]);
  if (!activity) return res.status(404).render('error', { message: '活动不存在', error: {} });
  db.run(`UPDATE activities SET title=?, description=?, type=?, location=?, start_time=?, end_time=?, max_participants=?, hours_per_session=?, status=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`,
    [title, description, type, location, start_time, end_time, parseInt(max_participants) || 0, parseFloat(hours_per_session) || 0, status, req.params.id]);
  res.redirect('/activities/' + req.params.id);
});

router.get('/:id', requireAuth, (req, res) => {
  const activity = db.get(`
    SELECT a.*, u.name as organizer_name
    FROM activities a
    JOIN users u ON a.organizer_id = u.id
    WHERE a.id = ?
  `, [req.params.id]);
  if (!activity) return res.status(404).render('error', { message: '活动不存在', error: {} });

  const registration = db.get('SELECT * FROM registrations WHERE activity_id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  const checkIn = db.get('SELECT * FROM check_ins WHERE activity_id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  const participants = db.query(`
    SELECT u.id, u.name, u.student_id, u.class, r.status as reg_status, c.status as checkin_status
    FROM registrations r
    JOIN users u ON r.user_id = u.id
    LEFT JOIN check_ins c ON c.activity_id = r.activity_id AND c.user_id = r.user_id
    WHERE r.activity_id = ? AND r.status = 'approved'
    ORDER BY r.registered_at
  `, [req.params.id]);

  const evaluated = db.get('SELECT id FROM evaluations WHERE activity_id = ? AND user_id = ?', [req.params.id, req.session.userId]);

  const myProofs = db.query('SELECT * FROM service_proofs WHERE activity_id = ? AND user_id = ? ORDER BY created_at DESC', [req.params.id, req.session.userId]);

  const evaluations = db.query(`
    SELECT e.rating, e.comment, e.created_at, u.name as user_name
    FROM evaluations e
    JOIN users u ON e.user_id = u.id
    WHERE e.activity_id = ?
    ORDER BY e.created_at DESC
  `, [req.params.id]);

  const avgRating = db.get('SELECT AVG(rating) as avg_rating, COUNT(*) as count FROM evaluations WHERE activity_id = ?', [req.params.id]);

  const approvedHours = db.get("SELECT * FROM service_hours WHERE activity_id = ? AND user_id = ? AND status='approved'", [req.params.id, req.session.userId]);
  const myCert = db.get('SELECT * FROM certificates WHERE activity_id = ? AND user_id = ?', [req.params.id, req.session.userId]);

  res.render('activities/detail', { activity, registration, checkIn, participants, evaluated, myProofs, approvedHours, myCert, evaluations, avgRating });
});

router.post('/:id/status', requireRole('admin', 'teacher'), (req, res) => {
  const { status } = req.body;
  db.run('UPDATE activities SET status=?, updated_at=CURRENT_TIMESTAMP WHERE id=?', [status, req.params.id]);
  res.redirect('/activities/' + req.params.id);
});

module.exports = router;
