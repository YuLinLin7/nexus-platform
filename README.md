# NEXUS — 个人新闻资讯与数字资源共享平台

> **当前状态**：第 3 阶段真实 Supabase Auth 已接入（注册/邮箱验证/登录/退出/找回密码/个人资料/服务端权限守卫），等待填入真实 `.env.local` 并重建后联调。
>
> **本轮调整**：① 新增私信对话功能（本地预览模式），入口在左侧边栏「用户中心」上方，未读消息在右上角头像右下角显示小红点；② 左侧边栏不放新闻频道，顺序为新闻首页 / 文件资源中心 / 私信对话 / 用户中心 / 站长管理后台；③ 注册页与数据库迁移强制要求头像、用户名与 11 位纯数字 ID；④ 新闻版面新增「并排 / 列表」切换按钮（记忆用户选择）。
>
> **项目目录**：当前开发目录为 `D:\DATA\Demo\workspace\NEXUS`，后续所有编辑均在此完成。
>
> **重要说明**：当前环境中尚未配置 Supabase、Cloudflare R2、Cloudflare Workers、AI API 及邮件服务。前台首页与管理后台的 UI 页面目前使用**明确标注的原型结构占位数据**用于视觉与交互评审，不包含任何伪造的真实登录、真实新闻抓取、真实文件上传或真实业务统计。

## 项目定位

**NEXUS** 是一个集新闻资讯聚合、数字资源上传下载、用户体系、低调私聊与站长管理后台于一体的现代化综合平台。

- **视觉风格**：现代媒体网站 + SaaS 产品设计语言（深蓝 `#0B1B3B`、纯净白 `#FFFFFF`、浅灰 `#F4F6F9`、蓝色强调 `#2563EB`）。
- **核心模块**：首页 / 新闻中心（站内图文阅读 + 并排/列表切换）/ 资源中心 / 私信对话（本地预览模式，入口在左侧「用户中心」上方）/ 用户中心（注册必填头像、用户名、11 位数字 ID）/ 站长管理后台（13 个模块）/ 自动新闻采集系统。
- **架构原则**：职责分离、服务端鉴权、最小权限、可扩展插件化接口、优先使用免费托管额度。

## 目录结构

```text
NEXUS/
├── .env.example                      # 环境变量模板与说明
├── README.md                         # 项目总览与快速启动说明
├── next.config.ts                    # Next.js 配置
├── package.json                      # 依赖与脚本
├── postcss.config.mjs                # PostCSS / Tailwind 配置
├── tsconfig.json                     # TypeScript 配置
├── docs/
│   ├── ARCHITECTURE.md               # 总体架构、ER 图、页面路由、权重算法、安全与扩展设计
│   ├── DEPLOYMENT.md                 # 免费部署方案、环境变量清单、备份与恢复方案
│   └── ui-preview/                   # 零构建高保真 UI 原型预览（不依赖 Node.js，可直接浏览器查看）
│       ├── index.html                # 前台首页高保真原型
│       ├── admin.html                # 站长管理后台高保真原型
│       └── styles.css                # 设计系统样式与响应式布局
├── supabase/
│   └── migrations/
│       └── 20261231222500_initial_schema.sql # PostgreSQL 完整表结构、索引、触发器与 RLS 安全策略
├── workers/
│   └── news-collector/
│       └── README.md                 # Cloudflare Workers 定时 RSS/API 采集器预留设计
└── src/
    ├── app/
    │   ├── globals.css               # Tailwind 与 NEXUS 设计令牌
    │   ├── layout.tsx                # 根布局与元数据
    │   ├── page.tsx                  # 前台首页（高保真 UI）
    │   └── admin/
    │       └── page.tsx              # 站长管理后台（高保真 UI）
    ├── components/
    │   ├── chat/
    │   │   ├── ChatProvider.tsx      # 未读计数、会话状态与聊天操作上下文（可替换 Supabase 适配器）
    │   │   └── ChatView.tsx          # 私信会话界面：会话列表、未读徽章、已读状态、屏蔽/举报
    │   ├── layout/
    │   │   ├── NewsShell.tsx         # 左侧可收起边栏（私信入口在用户中心上方）+ 头像未读红点
    │   │   ├── SiteHeader.tsx        # 早期顶部导航组件（保留兼容，不含私聊入口）
    │   │   └── SiteFooter.tsx        # 统一页脚与未配置服务状态提示
    │   ├── home/
    │   │   └── HomeView.tsx          # 前台首页视图组件
    │   └── admin/
    │       └── AdminDashboardView.tsx # 管理后台 13 模块交互视图组件
    ├── config/
    │   ├── site.ts                   # 站点常量、支持格式与新闻分类定义
    │   └── navigation.ts             # 前台与后台导航结构
    ├── data/
    │   └── prototype-preview.ts      # 仅用于 Phase 1 UI 评审的占位数据（明确标识为非真实数据）
    ├── lib/
    │   ├── chat/types.ts             # 聊天领域模型与可扩展 ChatAdapter 接口
    │   ├── chat/local-adapter.ts     # 本地预览存储适配器（localStorage，明确标注非真实消息）
    │   ├── ranking.ts                # 综合新闻权重排序算法（纯函数）
    │   └── supabase/
    │       ├── client.ts             # 浏览器端 Supabase 客户端占位（仅使用 Anon Key）
    │       └── server.ts             # 服务端 Supabase 客户端占位（严格隔离 Service Role Key）
    └── types/
        └── nexus.ts                  # 全站 TypeScript 领域模型（与 SQL Schema 一一对应）
```

## 快速预览

### 方式 A：Next.js 生产/开发服务（推荐，已安装 Node.js 与 Git）
```bash
# 1. 复制环境变量模板（未填密钥时以明确标注的原型预览运行）
cp .env.example .env.local

# 2. 安装依赖
npm install

# 3. 开发模式或生产构建
npm run dev
# 或
npm run typecheck && npm run build && npm run start
```
访问 `http://localhost:3000`（首页）、`http://localhost:3000/auth/register`（注册校验页）、`http://localhost:3000/admin`（管理后台）。

### 方式 B：零构建静态原型预览
无需 Node.js，直接用浏览器打开：
- [docs/ui-preview/index.html](docs/ui-preview/index.html) — 前台首页高保真 UI
- [docs/ui-preview/admin.html](docs/ui-preview/admin.html) — 站长管理后台高保真 UI

## 分阶段开发路线图

- [x] **阶段 1**：需求分析、系统架构、ER 关系、页面路由、迁移脚本、文档与高保真 UI 原型
- [x] **阶段 2**：重构新闻为主布局与左侧可收起边栏（不含新闻频道）、图文新闻无限滚动与并排/列表切换、站内阅读详情页（底部原文链接）、资源中心、用户中心、注册强校验（头像/用户名/11 位数字 ID）、管理员发布新闻表单
- [x] **阶段 3**：接入 `@supabase/ssr` 与 Supabase Auth（邮箱注册/验证/登录/退出/找回密码）、头像存储桶迁移、中间件 + 服务端权限守卫、真实用户中心（待填入真实环境变量联调）
- [x] **阶段 4**：实现 RSS/Atom 自动采集（Cloudflare Workers Cron + 本地 CLI）、URL 规范化与 SHA-256 去重、指数退避重试、分类推断与权重排序；8 个公开 RSS 源已登记并真实入库 104 条新闻
- [ ] **阶段 5**：接入 Cloudflare R2 文件直传/授权下载、文件类型/魔数/大小检查与审核流
- [x] **阶段 2 补充**：聊天模块 UI 与本地预览交互（左侧「用户中心」上方入口、头像未读小红点、会话/已读/屏蔽/举报），明确标注非真实消息
- [ ] **阶段 6**：接入 Supabase Realtime 一对一私聊，替换 `ChatAdapter`，启用 `chat_*` 表 RLS 与实时发布
- [x] **阶段 7**：完成站长后台 13 模块真实 CRUD、二次确认、操作日志与系统设置（前台首页/详情页/资源中心同步接入真实数据）
- [ ] **阶段 8**：安全审计、端到端测试、移动端验收与生产部署

## 相关文档

- [系统架构与 ER 设计](docs/ARCHITECTURE.md)
- [环境变量说明](.env.example)
- [部署、备份与恢复文档](docs/DEPLOYMENT.md)
- [数据库初始迁移脚本](supabase/migrations/20261231222500_initial_schema.sql)
