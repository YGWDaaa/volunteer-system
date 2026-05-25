const express = require('express');
const db = require('../database/db');
const { requireAuth } = require('../middleware/auth');
const router = express.Router();

router.post('/:activityId', requireAuth, (req, res) => {
  const { activityId } = req.params;
  const { rating, comment } = req.body;

  const registration = db.get('SELECT * FROM registrations WHERE activity_id = ? AND user_id = ? AND status = ?', [activityId, req.session.userId, 'approved']);
  if (!registration) return res.status(400).json({ error: '未参与该活动' });

  const existing = db.get('SELECT * FROM evaluations WHERE activity_id = ? AND user_id = ?', [activityId, req.session.userId]);
  if (existing) return res.status(400).json({ error: '已评价过' });

  db.run('INSERT INTO evaluations (activity_id, user_id, rating, comment) VALUES (?,?,?,?)',
    [activityId, req.session.userId, parseInt(rating), comment || null]);

  res.redirect('/activities/' + activityId);
});

module.exports = router;
