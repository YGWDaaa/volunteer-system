const express = require('express');
const db = require('../database/db');
const { requireAuth } = require('../middleware/auth');
const router = express.Router();

router.post('/:activityId/apply', requireAuth, (req, res) => {
  const { activityId } = req.params;
  const userId = req.session.userId;

  const activity = db.get('SELECT * FROM activities WHERE id = ?', [activityId]);
  if (!activity) return res.status(404).json({ error: '活动不存在' });

  if (activity.status !== 'open') return res.status(400).json({ error: '活动未在报名阶段' });

  if (activity.max_participants > 0 && activity.current_participants >= activity.max_participants) {
    return res.status(400).json({ error: '报名人数已满' });
  }

  const existing = db.get('SELECT * FROM registrations WHERE activity_id = ? AND user_id = ?', [activityId, userId]);
  if (existing) return res.status(400).json({ error: '已经报名过该活动' });

  db.run('INSERT INTO registrations (activity_id, user_id, status) VALUES (?,?,?)', [activityId, userId, 'approved']);
  db.run('UPDATE activities SET current_participants = current_participants + 1 WHERE id = ?', [activityId]);

  res.redirect('/activities/' + activityId);
});

router.post('/:activityId/cancel', requireAuth, (req, res) => {
  const { activityId } = req.params;
  const userId = req.session.userId;

  const reg = db.get('SELECT * FROM registrations WHERE activity_id = ? AND user_id = ?', [activityId, userId]);
  if (!reg) return res.status(404).json({ error: '未找到报名记录' });

  db.run('UPDATE registrations SET status=?, updated_at=CURRENT_TIMESTAMP WHERE id=?', ['cancelled', reg.id]);
  db.run('UPDATE activities SET current_participants = MAX(0, current_participants - 1) WHERE id = ?', [activityId]);

  res.redirect('/activities/' + activityId);
});

router.get('/my', requireAuth, (req, res) => {
  const registrations = db.query(`
    SELECT r.*, a.title, a.start_time, a.end_time, a.status as activity_status, a.type
    FROM registrations r
    JOIN activities a ON r.activity_id = a.id
    WHERE r.user_id = ?
    ORDER BY r.registered_at DESC
  `, [req.session.userId]);

  res.render('student/my-activities', { registrations });
});

module.exports = router;
