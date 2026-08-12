# 志愿工时管理系统

一个基于 Node.js + Express + SQLite 的全栈志愿活动管理平台，独立开发，涵盖从数据库设计到前端交互的完整开发链路。

## 功能

- **用户管理**：三级角色权限（管理员、教师、学生），注册/登录
- **活动管理**：发布、编辑、浏览、搜索、状态流转（草稿→开放→结束）
- **报名审批**：学生报名 → 教师审核 → 通过/驳回
- **签到打卡**：活动现场签到，记录出勤状态（正常/迟到/缺席）
- **工时管理**：工时申请、审核、累计统计
- **证明材料**：文件上传（图片/PDF）、在线审核
- **证书生成**：自动生成志愿服务证书（PPT格式导出）
- **活动评价**：评分 + 文字评价，支持平均分统计
- **个人档案**：学生可查看自己参与的所有活动、工时汇总

## 技术栈

| 分类 | 技术 |
| ---- | ---- |
| 后端框架 | Node.js + Express |
| 前端模板 | EJS 模板引擎 |
| 数据库 | SQLite（sql.js WASM 离线数据库） |
| 鉴权 | express-session + bcryptjs |
| 文件上传 | multer |
| 二维码 | qrcode |
| 文档导出 | pptxgenjs |

## 快速开始

```bash
git clone https://github.com/YGWDaaa/volunteer-system.git
cd volunteer-system
npm install
npm start
```

浏览器打开 http://localhost:3000

### 默认账号

| 角色 | 用户名 | 密码 |
| ---- | ---- | ---- |
| 管理员 | admin | admin123 |
| 教师 | teacher | teacher123 |
| 学生 | student | student123 |

## 数据库设计

8 张数据表，涵盖用户、活动、报名、签到、工时、证明材料、评价、证书：

| 表名 | 说明 |
| ---- | ---- |
| users | 用户（管理员/教师/学生） |
| activities | 志愿活动 |
| registrations | 活动报名记录 |
| check_ins | 签到记录 |
| service_proofs | 服务证明材料 |
| service_hours | 服务工时 |
| evaluations | 活动评价 |
| certificates | 证书记录 |

## 项目结构

```
├── app.js                # 入口文件
├── config.js             # 配置文件
├── database/
│   └── db.js             # 数据库初始化、建表、种子数据、查询封装
├── middleware/
│   └── auth.js           # 鉴权中间件（login/role检查）
├── routes/               # 11 个路由模块
│   ├── auth.js           # 登录/注册
│   ├── activities.js     # 活动管理
│   ├── registrations.js  # 报名管理
│   ├── checkins.js       # 签到管理
│   ├── hours.js          # 工时管理
│   ├── proofs.js         # 证明材料
│   ├── evaluations.js    # 活动评价
│   ├── certificates.js   # 证书管理
│   ├── archives.js       # 个人档案
│   ├── admin.js          # 管理员面板
│   └── student.js        # 学生面板
├── views/                # EJS 模板（26个页面）
├── public/               # 静态资源
│   └── uploads/           # 上传文件存储
└── test/                 # 测试用例
```

## 作者

顾哲阳 - 南京中医药大学 人工智能专业 2027届
