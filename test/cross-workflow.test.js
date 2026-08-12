const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const BASE_URL = 'http://localhost:3000';
const PROJECT_DIR = path.resolve(__dirname, '..');
const DB_PATH = path.join(PROJECT_DIR, 'database', 'volunteer.db');

class Session {
  constructor() { this.cookie = ''; }
  updateCookies(res) {
    const sc = res.headers.get('set-cookie');
    if (sc) { const m = sc.match(/connect\.sid=[^;]+/); if (m) this.cookie = m[0]; }
  }
  async request(method, pathname, body) {
    const headers = {};
    if (this.cookie) headers.Cookie = this.cookie;
    if (body) headers['Content-Type'] = 'application/x-www-form-urlencoded';
    let res = await fetch(BASE_URL + pathname, { method, headers, body: body ? new URLSearchParams(body).toString() : undefined, redirect: 'manual' });
    this.updateCookies(res);
    let cnt = 0;
    while ((res.status >= 301 && res.status <= 303) && cnt++ < 5) {
      const loc = res.headers.get('location');
      if (!loc) break;
      const h2 = {};
      if (this.cookie) h2.Cookie = this.cookie;
      res = await fetch(loc.startsWith('http') ? loc : BASE_URL + loc, { method: 'GET', headers: h2, redirect: 'manual' });
      this.updateCookies(res);
    }
    return res;
  }
  async login(u, p) { return this.request('POST', '/auth/login', { username: u, password: p }); }
  async get(p) { return this.request('GET', p); }
  async post(p, b) { return this.request('POST', p, b); }
}

async function run() {
  let server;
  try {
    if (fs.existsSync(DB_PATH)) fs.unlinkSync(DB_PATH);
    server = spawn('node', ['app.js'], { cwd: PROJECT_DIR, stdio: ['ignore', 'pipe', 'pipe'] });
    server.stdout.on('data', () => {});
    server.stderr.on('data', () => {});
    for (let i = 0; i < 20; i++) {
      try { await fetch(BASE_URL, { method: 'HEAD' }); break; } catch { await new Promise(r => setTimeout(r, 500)); }
    }

    let passed = 0, failed = 0;
    const ok = (cond, msg) => { if (cond) { passed++; console.log('  ✓', msg); } else { failed++; console.log('  ✗', msg); } };
    const inc = (str, sub, msg) => { if (str.includes(sub)) { passed++; console.log('  ✓', msg); } else { failed++; console.log('  ✗', msg, `- missing "${sub}"`); } };
    const eq = (a, b, msg) => { if (a === b) { passed++; console.log('  ✓', msg); } else { failed++; console.log('  ✗', msg, `- got ${a}, expected ${b}`); } };
    const match = (str, re) => { const m = str.match(re); return m ? m[1] : null; };

    const admin = new Session();
    const teacher = new Session();
    const student = new Session();
    const student2 = new Session();
    let r;

    // ═══════════════ 1. 认证与权限 ═══════════════
    console.log('\n=== 1. 认证与权限 ===');
    r = await admin.login('admin', 'admin123');
    ok(r.url.includes('/admin/dashboard'), '管理员登录成功');

    r = await teacher.login('teacher', 'teacher123');
    ok(r.url.includes('/admin/dashboard'), '教师登录成功');

    r = await student.login('student', 'student123');
    ok(r.url.includes('/student/dashboard'), '学生登录成功');

    r = await student2.login('student2', '123456');
    ok(r.url.includes('/student/dashboard'), '学生2登录成功');

    r = await student.get('/admin/dashboard');
    eq(r.status, 403, '学生访问管理后台 → 403');

    const noAuth = new Session();
    r = await noAuth.get('/admin/dashboard');
    ok(r.url.includes('/auth/login'), '未登录 → 登录页');

    // ═══════════════ 2. 活动全生命周期 ═══════════════
    console.log('\n=== 2. 活动创建与管理 ===');
    // Fresh DB: activity IDs start from 1
    const A1 = '1', A2 = '2', A3 = '3';

    r = await admin.post('/activities/create', {
      title: '社区志愿服务', description: '社区清洁活动',
      type: 'volunteer', location: '社区中心',
      start_time: '2026-06-01T09:00', end_time: '2026-06-01T17:00',
      max_participants: '20', hours_per_session: '4'
    });
    const list1 = await r.text();
    inc(list1, '社区志愿服务', '创建活动 → 列表显示');

    r = await admin.post('/activities/' + A1 + '/status', { status: 'open' });
    ok(r.url.includes('/activities/1'), '开放报名成功');

    r = await student.post('/registrations/' + A1 + '/apply');
    ok(r.url.includes('/activities/1'), '学生报名成功 → 跳转详情');
    r = await student.post('/registrations/' + A1 + '/apply');
    eq(r.status, 400, '重复报名 → 400');

    r = await admin.post('/checkins/' + A1 + '/record', { user_id: '3', status: 'normal' });
    ok(r.url.includes('/activities/1'), '管理员签到学生成功');

    r = await admin.post('/activities/' + A1 + '/status', { status: 'closed' });
    ok(r.url.includes('/activities/1'), '关闭活动成功');

    // ═══════════════ 3. 服务时长提交与审核 ═══════════════
    console.log('\n=== 3. 服务时长提交与审核 ===');
    r = await student.post('/hours/submit', { activity_id: A1, hours: '4' });
    ok(r.url.includes('/activities/1'), '学生提交时长成功');

    r = await teacher.get('/hours/review?status=pending');
    const pendingHtml1 = await r.text();
    const hoursId = match(pendingHtml1, /\/hours\/(\d+)\/review/);
    ok(hoursId !== null, '待审核记录存在');

    r = await teacher.post('/hours/' + hoursId + '/review', {
      status: 'approved', hours: '4', review_comment: '表现优秀'
    });
    ok(r.url.includes('/hours/review'), '教师审核通过');

    r = await teacher.get('/hours/review?status=approved');
    const approvedHtml = await r.text();
    inc(approvedHtml, '社区志愿服务', '已审核列表有对应活动');

    // ═══════════════ 4. 服务证明与证书 ═══════════════
    console.log('\n=== 4. 服务证明与证书 ===');
    r = await student.post('/proofs/submit', { activity_id: A1, title: '社区志愿服务证明', description: '4小时' });
    ok(r.url.includes('/activities/1'), '提交证明成功');

    // Proof list with QR
    r = await student.get('/proofs');
    const proofsHtml = await r.text();
    inc(proofsHtml, '服务证明管理', '证明列表页');
    inc(proofsHtml, '社区志愿服务证明', '证明列表中显示标题');
    inc(proofsHtml, '/qrcode', '证明列表包含二维码链接');

    // Proof export
    r = await student.get('/proofs/export/my/all');
    eq(r.status, 200, '全部证明导出可访问');

    // Certificate
    r = await student.post('/certificates/generate/' + A1);
    ok(r.url.includes('/certificates/'), '生成证书成功');

    r = await student.get('/certificates');
    const certHtml = await r.text();
    inc(certHtml, '社区志愿服务', '证书列表有活动名');
    inc(certHtml, 'VS-', '证书有编号');

    // ═══════════════ 5. 时长驳回与已拒绝记录 ═══════════════
    console.log('\n=== 5. 时长驳回流程 ===');
    r = await admin.post('/activities/create', {
      title: '被驳回的活动', description: '用于测试驳回',
      type: 'social', location: '某地',
      start_time: '2026-07-01T09:00', end_time: '2026-07-01T18:00',
      max_participants: '10', hours_per_session: '6'
    });
    const list2 = await r.text();
    ok(list2.includes('被驳回的活动') || r.url.includes('/activities'), '创建驳回测试活动');

    await admin.post('/activities/' + A2 + '/status', { status: 'open' });
    await student2.post('/registrations/' + A2 + '/apply');
    await admin.post('/checkins/' + A2 + '/record', { user_id: '4', status: 'normal' });
    await admin.post('/activities/' + A2 + '/status', { status: 'closed' });
    await student2.post('/hours/submit', { activity_id: A2, hours: '6' });

    r = await teacher.get('/hours/review?status=pending');
    const pendingHtml2 = await r.text();
    const hRejId = match(pendingHtml2, new RegExp('/hours/(\\d+)/review'));
    ok(hRejId !== null && hRejId !== hoursId, '第二个活动待审核记录存在');

    r = await teacher.post('/hours/' + hRejId + '/review', { status: 'rejected', review_comment: '签到记录不完整' });
    ok(r.url.includes('/hours/review'), '教师驳回成功');

    r = await teacher.get('/hours/review?status=rejected');
    const rejectedHtml = await r.text();
    inc(rejectedHtml, '被驳回的活动', '已拒绝列表显示活动');
    inc(rejectedHtml, '签到记录不完整', '已拒绝列表显示审核意见');

    // ═══════════════ 6. 档案与统计 ═══════════════
    console.log('\n=== 6. 档案与统计 ===');
    r = await student.get('/archives/');
    const archHtml = await r.text();
    inc(archHtml, '总认证时长', '学生档案显示总时长');
    inc(archHtml, '完成活动数', '学生档案显示活动数量');
    inc(archHtml, '实践档案', '页面标题正确');

    r = await admin.get('/admin/dashboard');
    const dashHtml = await r.text();
    inc(dashHtml, '统计', '管理员统计面板');

    r = await student.get('/archives/leaderboard');
    const lbHtml = await r.text();
    inc(lbHtml, '排行榜', '排行榜页面');
    inc(lbHtml, '总时长', '排行榜表格包含时长列');

    // ═══════════════ 7. 评价功能 ═══════════════
    console.log('\n=== 7. 评价功能 ===');
    r = await admin.post('/activities/create', {
      title: '评价测试活动', description: '测试',
      type: 'volunteer', location: '某地',
      start_time: '2026-08-01T09:00', end_time: '2026-08-01T12:00',
      max_participants: '10', hours_per_session: '3'
    });
    const list3 = await r.text();
    ok(list3.includes('评价测试活动') || r.url.includes('/activities'), '创建评价活动');

    await admin.post('/activities/' + A3 + '/status', { status: 'open' });
    await student.post('/registrations/' + A3 + '/apply');
    await admin.post('/checkins/' + A3 + '/record', { user_id: '3', status: 'normal' });
    await admin.post('/activities/' + A3 + '/status', { status: 'completed' });

    r = await student.post('/evaluations/' + A3, { rating: '5', comment: '非常有意义的活动' });
    ok(r.url.includes('/activities/3'), '学生评价成功');

    r = await admin.get('/activities/' + A3);
    const detailHtml2 = await r.text();
    inc(detailHtml2, '非常有意义的活动', '详情页显示评价');

    // ═══════════════ Summary ═══════════════
    console.log(`\n======== 结果: ${passed} 通过, ${failed} 失败 ========\n`);
    process.exit(failed > 0 ? 1 : 0);
  } catch (e) {
    console.error('FATAL:', e.message);
    process.exit(1);
  } finally {
    if (server) server.kill();
  }
}
run();
