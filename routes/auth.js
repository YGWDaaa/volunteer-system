const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../database/db');
const router = express.Router();

router.get('/login', (req, res) => {
  if (req.session.userId) return res.redirect('/');
  res.render('auth/login', { error: null, registered: req.query.registered === '1' });
});

router.post('/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.render('auth/login', { error: '请输入用户名和密码' });
  }
  const user = db.get('SELECT * FROM users WHERE username = ?', [username]);
  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.render('auth/login', { error: '用户名或密码错误' });
  }
  req.session.userId = user.id;
  req.session.role = user.role;
  req.session.name = user.name;
  res.redirect('/');
});

router.get('/register', (req, res) => {
  if (req.session.userId) return res.redirect('/');
  res.render('auth/register', { error: null });
});

router.post('/register', (req, res) => {
  const { username, password, confirmPassword, name, student_id, class: cls } = req.body;
  if (!username || !password || !name) {
    return res.render('auth/register', { error: '请填写必填字段' });
  }
  if (password !== confirmPassword) {
    return res.render('auth/register', { error: '两次密码不一致' });
  }
  if (password.length < 6) {
    return res.render('auth/register', { error: '密码至少6位' });
  }
  const existing = db.get('SELECT id FROM users WHERE username = ?', [username]);
  if (existing) {
    return res.render('auth/register', { error: '用户名已存在' });
  }
  const hashed = bcrypt.hashSync(password, 10);
  db.run('INSERT INTO users (username, password, name, role, student_id, class) VALUES (?,?,?,?,?,?)',
    [username, hashed, name, 'student', student_id || null, cls || null]);
  res.redirect('/auth/login?registered=1');
});

router.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/auth/login');
});

module.exports = router;
