const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const DB_PATH = path.join(__dirname, 'database', 'volunteer.db');

async function seed() {
  const SQL = await initSqlJs();
  const buffer = fs.readFileSync(DB_PATH);
  const db = new SQL.Database(buffer);

  const run = (sql, params = []) => { db.run(sql, params); };
  const get = (sql, params = []) => {
    const stmt = db.prepare(sql);
    if (params.length) stmt.bind(params);
    let row = null;
    if (stmt.step()) row = stmt.getAsObject();
    stmt.free();
    return row;
  };
  const query = (sql, params = []) => {
    const stmt = db.prepare(sql);
    if (params.length) stmt.bind(params);
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    stmt.free();
    return rows;
  };
  const save = () => {
    fs.writeFileSync(DB_PATH, Buffer.from(db.export()));
  };

  const existingActivities = query('SELECT COUNT(*) as c FROM activities');
  if (existingActivities[0].c === 0) {
    const activities = [
      ['社区环境清洁活动', '清理社区垃圾、打扫公共区域、美化环境', 'volunteer', '阳光社区', '2026-03-15 08:00:00', '2026-03-15 12:00:00', 30, 4, 'completed', 1],
      ['敬老院慰问活动', '陪伴老人聊天、表演节目、送去温暖', 'social', '夕阳红敬老院', '2026-04-10 14:00:00', '2026-04-10 17:00:00', 20, 3, 'completed', 1],
      ['企业调研实践', '参观高新科技企业，了解运营模式', 'practice', '高新科技园', '2026-05-05 08:00:00', '2026-05-05 16:00:00', 25, 8, 'completed', 2],
      ['图书馆志愿服务', '整理图书、引导读者、维护秩序', 'volunteer', '市图书馆', '2026-05-20 09:00:00', '2026-05-20 12:00:00', 15, 3, 'completed', 1],
      ['交通文明劝导', '在主要路口协助交警维持交通秩序', 'volunteer', '市中心路口', '2026-06-05 07:00:00', '2026-06-05 09:00:00', 20, 2, 'open', 2],
      ['乡村支教活动', '为乡村小学生辅导功课、开展兴趣课程', 'practice', '阳光小学', '2026-07-01 09:00:00', '2026-07-01 16:00:00', 10, 7, 'open', 1],
    ];
    const ins = `INSERT INTO activities (title,description,type,location,start_time,end_time,max_participants,hours_per_session,status,organizer_id) VALUES (?,?,?,?,?,?,?,?,?,?)`;
    activities.forEach(a => run(ins, a));
    save();
    console.log('Created 6 activities');
  }

  const students = query("SELECT id, name FROM users WHERE role='student' ORDER BY id");
  const activityIds = [1, 2, 3, 4];
  const checkinStatuses = ['normal', 'normal', 'normal', 'late', 'normal'];
  const hourValues = { 1: 4, 2: 3, 3: 8, 4: 3 };
  const hourVariations = [0, 0.5, -0.5, 0, 1, -1, 0, 0, 0.5, 0];

  students.forEach((s, idx) => {
    const numActs = Math.min(activityIds.length, 1 + (idx % 3) + Math.floor(idx / 4));
    const selectedActs = activityIds.slice(0, numActs);

    selectedActs.forEach((aid, ai) => {
      const reg = get('SELECT id FROM registrations WHERE activity_id = ? AND user_id = ?', [aid, s.id]);
      if (!reg) {
        run('INSERT INTO registrations (activity_id, user_id, status) VALUES (?,?,?)', [aid, s.id, 'approved']);
        run('UPDATE activities SET current_participants = current_participants + 1 WHERE id = ?', [aid]);
      }

      const ci = get('SELECT id FROM check_ins WHERE activity_id = ? AND user_id = ?', [aid, s.id]);
      if (!ci) {
        const cStatus = checkinStatuses[(idx + ai) % checkinStatuses.length];
        run("INSERT INTO check_ins (activity_id, user_id, status) VALUES (?,?,?)", [aid, s.id, cStatus]);
      }

      const hr = get('SELECT id FROM service_hours WHERE activity_id = ? AND user_id = ?', [aid, s.id]);
      if (!hr) {
        const variation = hourVariations[idx % hourVariations.length];
        const baseHours = hourValues[aid] || 3;
        const finalHours = Math.max(1, baseHours + variation);
        run("INSERT INTO service_hours (user_id, activity_id, hours, status, reviewer_id, reviewed_at) VALUES (?,?,?,'approved',1,CURRENT_TIMESTAMP)", [s.id, aid, finalHours]);
      }
    });
  });

  save();
  const stats = query(`SELECT u.name, COALESCE(SUM(sh.hours),0) as total_hours, COUNT(DISTINCT sh.activity_id) as cnt
    FROM users u LEFT JOIN service_hours sh ON sh.user_id=u.id AND sh.status='approved'
    WHERE u.role='student' GROUP BY u.id ORDER BY total_hours DESC`);

  console.log('\n=== 排行榜数据生成完毕 ===');
  stats.forEach((s, i) => {
    console.log(`  ${i+1}. ${s.name.padEnd(6)} ${String(s.total_hours).padStart(4)} 小时  (${s.cnt} 次活动)`);
  });
  console.log(`\n共 ${stats.length} 名学生有活动记录`);
}

seed().catch(e => { console.error(e); process.exit(1); });
