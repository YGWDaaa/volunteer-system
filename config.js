module.exports = {
  port: 3000,
  sessionSecret: 'volunteer-system-secret-key-2024',
  uploadDir: 'public/uploads',
  maxUploadSize: 5 * 1024 * 1024,
  dbPath: 'database/volunteer.db',
  adminSeedUser: {
    username: 'admin',
    password: 'admin123',
    name: '系统管理员',
    role: 'admin'
  },
  teacherSeedUser: {
    username: 'teacher',
    password: 'teacher123',
    name: '指导教师',
    role: 'teacher'
  },
  studentSeedUser: {
    username: 'student',
    password: 'student123',
    name: '张三',
    role: 'student',
    student_id: '2024001',
    class: '计算机1班'
  }
};
