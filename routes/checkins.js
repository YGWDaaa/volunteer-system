const express = require('express');
const db = require('../database/db');
const { requireAuth, requireRole } = require('../middleware/auth');
const router = express.Router();

router.post('/:activityId', requireAuth, (req, res) => {
  const { activityId } = req.params;
  const userId = req.session.userId;

  const activity = db.get('SELECT * FROM activities WHERE id = ?', [activityId]);
  if (!activity) return res.status(404).json({ error: '活动不存在' });

  const registration = db.get('SELECT * FROM registrations WHERE activity_id = ? AND user_id = ? AND status = ?', [activityId, userId, 'approved']);
  if (!registration) return res.status(400).json({ error: '未报名或报名未通过' });

  const existing = db.get('SELECT * FROM check_ins WHERE activity_id = ? AND user_id = ?', [activityId, userId]);
  if (existing) return res.status(400).json({ error: '已签到' });

  const now = new Date();
  const startTime = new Date(activity.start_time.replace('T', ' ') + 'Z');
  const diffMs = now - startTime;
  const diffMin = diffMs / 60000;

  let status = 'normal';
  if (diffMin > 30) status = 'late';
  if (diffMin > 120 || now > new Date(activity.end_time.replace('T', ' ') + 'Z')) status = 'absent';

  db.run('INSERT INTO check_ins (activity_id, user_id, status) VALUES (?,?,?)', [activityId, userId, status]);

  res.redirect('/activities/' + activityId);
});

router.post('/:activityId/record', requireRole('admin', 'teacher'), (req, res) => {
  const { activityId } = req.params;
  const { user_id, status } = req.body;

  const existing = db.get('SELECT * FROM check_ins WHERE activity_id = ? AND user_id = ?', [activityId, user_id]);
  if (existing) {
    db.run('UPDATE check_ins SET status=?, check_in_time=CURRENT_TIMESTAMP WHERE id=?', [status, existing.id]);
  } else {
    db.run('INSERT INTO check_ins (activity_id, user_id, status) VALUES (?,?,?)', [activityId, user_id, status]);
  }
  res.redirect('/activities/' + activityId);
});

module.exports = router;
