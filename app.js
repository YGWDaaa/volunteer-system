const express = require('express');
const session = require('express-session');
const path = require('path');
const multer = require('multer');
const config = require('./config');
const db = require('./database/db');
const { loadUser } = require('./middleware/auth');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
  secret: config.sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 24 * 60 * 60 * 1000 }
}));

const storage = multer.diskStorage({
  destination: path.join(__dirname, config.uploadDir),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({
  storage,
  limits: { fileSize: config.maxUploadSize },
  fileFilter: (req, file, cb) => {
    const allowed = ['.jpg', '.jpeg', '.png', '.gif', '.pdf', '.doc', '.docx'];
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, allowed.includes(ext));
  }
});

app.use((req, res, next) => {
  res.locals.upload = upload;
  next();
});

app.use(loadUser);

app.use('/auth', require('./routes/auth'));
app.use('/activities', require('./routes/activities'));
app.use('/registrations', require('./routes/registrations'));
app.use('/checkins', require('./routes/checkins'));
app.use('/proofs', require('./routes/proofs'));
app.use('/hours', require('./routes/hours'));
app.use('/archives', require('./routes/archives'));
app.use('/admin', require('./routes/admin'));
app.use('/student', require('./routes/student'));
app.use('/certificates', require('./routes/certificates'));
app.use('/evaluations', require('./routes/evaluations'));

app.get('/', (req, res) => {
  if (!req.session.userId) return res.redirect('/auth/login');
  const role = req.session.role;
  if (role === 'admin' || role === 'teacher') return res.redirect('/admin/dashboard');
  return res.redirect('/student/dashboard');
});

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).render('error', { message: '服务器内部错误', error: process.env.NODE_ENV === 'development' ? err : {} });
});

async function start() {
  await db.initDatabase();
  app.listen(config.port, () => {
    console.log(`Volunteer System started`);
    console.log(`访问地址: http://localhost:${config.port}`);
    console.log(`管理员: admin / admin123`);
    console.log(`教师: teacher / teacher123`);
    console.log(`学生: student / student123`);
  });
}

start();
