const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const config = require('../config');

const DB_PATH = path.join(__dirname, 'volunteer.db');
let db = null;

async function initDatabase() {
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const buffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buffer);
  } else {
    db = new SQL.Database();
  }

  db.run('PRAGMA journal_mode=WAL');
  db.run('PRAGMA foreign_keys=ON');

  createTables();
  seedData();
  saveDatabase();

  return db;
}

function saveDatabase() {
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

function createTables() {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('student','teacher','admin')),
      student_id TEXT,
      class TEXT,
      phone TEXT,
      email TEXT,
      avatar TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      type TEXT NOT NULL CHECK(type IN ('volunteer','practice','social')),
      location TEXT,
      start_time DATETIME NOT NULL,
      end_time DATETIME NOT NULL,
      max_participants INTEGER DEFAULT 0,
      current_participants INTEGER DEFAULT 0,
      hours_per_session REAL DEFAULT 0,
      status TEXT DEFAULT 'draft' CHECK(status IN ('draft','open','closed','completed','cancelled')),
      organizer_id INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (organizer_id) REFERENCES users(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      activity_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','cancelled')),
      registered_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (activity_id) REFERENCES activities(id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      UNIQUE(activity_id, user_id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS check_ins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      activity_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      check_in_time DATETIME DEFAULT CURRENT_TIMESTAMP,
      status TEXT DEFAULT 'normal' CHECK(status IN ('normal','late','absent')),
      remark TEXT,
      FOREIGN KEY (activity_id) REFERENCES activities(id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      UNIQUE(activity_id, user_id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS service_proofs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      activity_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      file_path TEXT,
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
      reviewer_id INTEGER,
      review_comment TEXT,
      reviewed_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (activity_id) REFERENCES activities(id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (reviewer_id) REFERENCES users(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS service_hours (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      activity_id INTEGER NOT NULL,
      hours REAL NOT NULL DEFAULT 0,
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
      reviewer_id INTEGER,
      review_comment TEXT,
      reviewed_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (activity_id) REFERENCES activities(id),
      FOREIGN KEY (reviewer_id) REFERENCES users(id),
      UNIQUE(user_id, activity_id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS evaluations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      activity_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      comment TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (activity_id) REFERENCES activities(id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      UNIQUE(activity_id, user_id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS certificates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      activity_id INTEGER NOT NULL,
      certificate_no TEXT UNIQUE,
      issued_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (activity_id) REFERENCES activities(id)
    )
  `);

  db.run(`CREATE INDEX IF NOT EXISTS idx_registrations_user ON registrations(user_id)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_registrations_activity ON registrations(activity_id)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_checkins_activity ON check_ins(activity_id)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_service_hours_user ON service_hours(user_id)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_service_proofs_user ON service_proofs(user_id)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_activities_organizer ON activities(organizer_id)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_activities_status ON activities(status)`);
}

function seedData() {
  const existingUsers = query('SELECT COUNT(*) as count FROM users');
  if (existingUsers[0].count > 0) return;

  const hashPassword = (pwd) => bcrypt.hashSync(pwd, 10);

  run('INSERT INTO users (username, password, name, role, student_id, class) VALUES (?,?,?,?,?,?)',
    [config.adminSeedUser.username, hashPassword(config.adminSeedUser.password), config.adminSeedUser.name, config.adminSeedUser.role, null, null]);

  run('INSERT INTO users (username, password, name, role, student_id, class) VALUES (?,?,?,?,?,?)',
    [config.teacherSeedUser.username, hashPassword(config.teacherSeedUser.password), config.teacherSeedUser.name, config.teacherSeedUser.role, null, null]);

  run('INSERT INTO users (username, password, name, role, student_id, class) VALUES (?,?,?,?,?,?)',
    [config.studentSeedUser.username, hashPassword(config.studentSeedUser.password), config.studentSeedUser.name, config.studentSeedUser.role, config.studentSeedUser.student_id, config.studentSeedUser.class]);

  for (let i = 2; i <= 10; i++) {
    const sid = `2024${String(i).padStart(3, '0')}`;
    run('INSERT INTO users (username, password, name, role, student_id, class) VALUES (?,?,?,?,?,?)',
      [`student${i}`, hashPassword('123456'), `学生${i}`, 'student', sid, `计算机${(i % 3) + 1}班`]);
  }
}

function query(sql, params = []) {
  const stmt = db.prepare(sql);
  if (params && params.length > 0) stmt.bind(params);
  const results = [];
  while (stmt.step()) {
    results.push(stmt.getAsObject());
  }
  stmt.free();
  return results;
}

function run(sql, params = []) {
  db.run(sql, params);
  saveDatabase();
}

function get(sql, params = []) {
  const results = query(sql, params);
  return results.length > 0 ? results[0] : null;
}

function exec(sql) {
  db.exec(sql);
  saveDatabase();
}

module.exports = { initDatabase, query, run, get, exec, saveDatabase };
