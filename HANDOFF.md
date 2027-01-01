# NEXUS 项目交接说明书（HANDOFF）

> **交接时间**：2026-12-31 22:57（GMT+8）；**复核更新**：2027-01-01 00:03（GMT+8）
> **当前状态**：**已上线（2027-01-01 18:40 GMT+8）。** 生产站点 `https://nexus-platform-2027.netlify.app`（Netlify + Next.js Runtime v5）；GitHub 公开仓库 `https://github.com/YuLinLin7/nexus-platform`；Cloudflare Worker `nexus-news-collector` 每 15 分钟定时采集 8 个公开 RSS 源。阶段 3/7/4 均已完成并验收，Supabase 生产 Auth 回调白名单已由用户在 Dashboard 刷新确认留存。**可选复验：待 Supabase 邮件速率限制窗口恢复后做一次生产注册邮件联调。**
> **项目根目录**：`D:\DATA\Demo\workspace\NEXUS`（后续编辑均在此目录；注意 WorkBuddy 会话默认 cwd 可能是空目录，操作前先切到该路径）
> **本地预览**：`http://localhost:3000` / `http://127.0.0.1:3000`（本地服务当前未启动，启动命令见第六节；未登录访问 `/account` `/messages` `/admin` 307 跳转 `/auth/login`）
> **Git 状态**：`master` 分支，已推送至 `https://github.com/YuLinLin7/nexus-platform`；最新提交见 `git log -1`，`.env.local` 已被 `.gitignore` 忽略。
> **`.env.local` Supabase 键状态（00:02 复核，仅查空值）**：`NEXT_PUBLIC_SUPABASE_URL`、`NEXT_PUBLIC_SUPABASE_ANON_KEY`、`SUPABASE_SERVICE_ROLE_KEY`、`SUPABASE_DB_URL` **4 个全部已填且非空**；文件受 `.gitignore` 保护，未提交 Git、未外显密钥值。

---

## 一、已完成什么

### 阶段 1：架构与原型
- 完成总体架构设计、PostgreSQL ER 设计、页面路由规划、综合权重算法、安全与扩展设计（`docs/ARCHITECTURE.md`、`docs/DEPLOYMENT.md`、`README.md`、`.env.example`）。
- 完成零构建高保真 UI 原型（`docs/ui-preview/`）与初始数据库迁移脚本。

### 阶段 2：前台与后台 UI
- 前台以**新闻图文流为主 + 左侧可收起功能边栏**：每条新闻展示标题、封面图、简介；IntersectionObserver 向下连续滚动加载；支持「并排 / 列表」版面切换并记忆选择。
- 站内新闻详情页（正文站内阅读，底部附原文链接）；管理员后台「发布新闻」弹窗表单（13 个管理模块）。
- 左侧边栏顺序：`新闻首页 → 文件资源中心 → 私信对话 → 用户中心 → 站长管理后台`（不含新闻频道）。
- 注册强校验：头像、用户名（3~20 位唯一）、11 位纯数字 ID（唯一），数据库触发器与 RLS 二次强制。
- 上传策略：当前仅开放管理员上传，管理员上限 500 MB、普通用户预留 100 MB；阶段 4 采集锁定 `rss_only`（仅原始 RSS 摘要，不调用 AI）。

### 阶段 2 补充：聊天 UI（本地预览模式）
- 入口位于左侧边栏「用户中心」上方，带未读数字徽章；右上角头像右下角在未读时显示小红点（打开会话已读后消失）。
- 会话列表、消息气泡、已读/未读回执、屏蔽用户（二次确认）、举报用户、新建本地会话、重置预览数据；移动端适配。
- 页面顶部明确标注「本地预览模式 · 尚未接入 Supabase Realtime」，消息仅存本机浏览器，不伪造真实用户消息。

### 阶段 3：真实 Supabase Auth（本轮完成）
- 接入 `@supabase/ssr` 与 `@supabase/supabase-js`；浏览器端与 Cookie 服务端客户端分离，Service Role Key 仅在服务端使用。
- 真实认证流程：邮箱注册（头像上传至 Supabase Storage `avatars` 桶 + 强校验）、邮箱验证回调、登录、退出、找回密码、重设密码。
- `src/middleware.ts` 刷新会话并守卫 `/account`、`/messages`、`/admin`；`/admin/page.tsx` 服务端再次校验管理员角色，普通用户不得访问。
- 真实用户中心：个人资料（昵称/简介/头像可编辑）、我的收藏、我的上传、我的下载、消息通知，全部受 RLS 约束；`role`/`status` 由数据库触发器锁定，普通用户无法自行提权。
- 头像存储桶迁移 `supabase/migrations/20261231225000_avatars_storage.sql`；直连迁移脚本 `scripts/apply-migration.mjs` 与 `npm run db:migrate`。

### 线上数据库状态
- 用户已在 Supabase 执行初始迁移，Table Editor 的 `public` schema 下 **17 张表已全部生成**（`profiles`、`news_categories`、`news_sources`、`news_articles`、`ingestion_jobs`、`news_bookmarks`、`reading_history`、`resource_files`、`file_download_logs`、`chat_threads`、`chat_messages`、`user_blocks`、`chat_reports`、`announcements`、`notifications`、`site_settings`、`audit_logs`）。
- `avatars` 存储桶迁移**尚未执行**（见待办）。

---

## 二、改了哪些文件

### 本阶段（阶段 3）新增 / 重写
| 文件 | 说明 |
| --- | --- |
| `src/lib/supabase/client.ts` | 浏览器端 `createBrowserClient` + `isSupabaseConfigured()`，仅公开 key |
| `src/lib/supabase/server.ts` | Cookie 服务端客户端、`getCurrentUser`、`getProfile`、`isAdminProfile`、`getSupabaseAdminClient`（服务端专用） |
| `src/middleware.ts` | 会话刷新 + `/account` `/messages` `/admin` 权限守卫（未配置时放行预览） |
| `src/app/actions/auth.ts` | 服务端动作：注册、登录、退出、找回密码、重设密码、更新资料、头像上传 |
| `src/app/auth/login/page.tsx` | 登录页 |
| `src/app/auth/callback/route.ts` | 邮箱验证 / OAuth code 换取会话回调 |
| `src/app/auth/forgot-password/page.tsx` | 找回密码页 |
| `src/app/auth/reset-password/page.tsx` | 重设密码页 |
| `src/app/auth/register/page.tsx` | 重写为真实注册（服务端二次校验 + 头像上传） |
| `src/components/account/ProfileEditor.tsx` | 昵称/简介/头像编辑表单 |
| `src/app/account/page.tsx` | 重写为服务端组件，读取真实 profile 与收藏/上传/下载/通知 |
| `src/app/admin/page.tsx` | 增加服务端管理员校验 |
| `src/components/layout/NewsShell.tsx` | 真实头像/昵称/邮箱/退出登录，管理员入口按角色显示，保留未读红点 |
| `supabase/migrations/20261231225000_avatars_storage.sql` | `avatars` 存储桶与 RLS 策略 |
| `supabase/migrations/20261231222500_initial_schema.sql` | 由 `0001_initial_schema.sql` 重命名（CLI 要求 14 位时间戳前缀） |
| `scripts/apply-migration.mjs` | 直连 `SUPABASE_DB_URL` 执行迁移的 Node 脚本 |
| `package.json` / `package-lock.json` | 新增 `@supabase/ssr`、`@supabase/supabase-js`、`pg`、`db:migrate` 脚本 |
| `.env.example` / `.gitignore` | 新增 `SUPABASE_DB_URL` 说明；忽略 `.env.local` 与构建产物 |
| `README.md` / `docs/DEPLOYMENT.md` / `docs/ARCHITECTURE.md` | 同步阶段 3 状态、CLI 迁移与排查说明 |

### 聊天模块（阶段 2 补充）
- `src/lib/chat/types.ts`、`src/lib/chat/local-adapter.ts`
- `src/components/chat/ChatProvider.tsx`、`src/components/chat/ChatView.tsx`
- `src/app/messages/page.tsx`、`src/app/layout.tsx`（挂载 `ChatProvider`）

### 阶段 7：后台 13 模块真实 CRUD + 前台真实数据
| 文件 | 说明 |
| --- | --- |
| `src/lib/admin/types.ts` | 管理员数据快照与 13 张表行类型、`getSettingValue()` |
| `src/lib/admin/query.ts` | `getAdminSnapshot()`：管理员会话下并行读取 13 模块真实数据、统计与 `getServerServiceStatus()` |
| `src/app/actions/admin.ts` | `runAdminAction()`：统一 Server Action 入口，管理员二次校验 + 各模块 CRUD + `audit_logs` 审计 + `revalidatePath` |
| `src/app/admin/page.tsx` | `force-dynamic` 服务端读取快照并传给后台视图 |
| `src/components/admin/AdminDashboardView.tsx` | 重写为真实数据驱动，覆盖 13 模块列表/表单/二次确认/反馈，移除全部 `PREVIEW_*` 引用 |
| `src/lib/public-data.ts` | 前台只读映射：已发布新闻、单篇新闻、已审核资源文件 |
| `src/app/page.tsx`、`src/app/news/[id]/page.tsx`、`src/app/resources/page.tsx` | 切换为真实 Supabase 数据，`force-dynamic` |
| `src/components/home/HomeView.tsx`、`src/components/layout/SiteFooter.tsx` | 接收真实新闻数组、真实外部服务配置状态，空态提示 |

### 阶段 4：RSS 自动采集
| 文件 | 说明 |
| --- | --- |
| `workers/news-collector/src/collector.ts` | RSS/Atom 解析、URL 规范化、SHA-256 去重、分类推断、权重打分、重试、`ingestion_jobs` 日志 |
| `workers/news-collector/src/index.ts` | Cloudflare Worker `scheduled` + `fetch` 手动触发入口 |
| `workers/news-collector/wrangler.toml` | Cron `*/15 * * * *` 与 `MAX_ARTICLES_PER_SOURCE=15` |
| `workers/news-collector/README.md` | 本地运行与 Worker 部署命令 |
| `scripts/seed-sources.mjs`、`scripts/collect-news.mjs` | 幂等登记 8 个 RSS 源；本地 CLI 采集（支持 `HTTPS_PROXY`） |
| `package.json` / `package-lock.json` | 新增 `fast-xml-parser`、`undici`（dev）与 `collect` / `collect:dry` / `collector:deploy` 脚本 |

---

## 三、关键决定

1. **职责分离**：Next.js 负责 UI 与服务端动作；Supabase 负责 PostgreSQL / Auth / Realtime；Cloudflare R2 负责大文件对象存储；Cloudflare Workers 负责定时 RSS 采集。大文件不入库，密钥只走环境变量。
2. **权限最小化**：Service Role Key 仅 `src/lib/supabase/server.ts` 的服务端函数使用；`getSupabaseAdminClient()` 仅供服务端上传头像等受信任操作；前端只拿 `NEXT_PUBLIC_` 公开变量。
3. **防提权**：`profiles.role` / `status` 由 `prevent_privilege_escalation` 触发器锁定，管理员后台由 middleware + 服务端双重校验。
4. **聊天先做本地预览适配器**：`ChatAdapter` 接口预留，当前 `localChatAdapter` 仅存 localStorage 并明确标注非真实消息；阶段 6 替换为 `SupabaseChatAdapter` 即可接入 Realtime，页面与侧边栏无需重写。
5. **不伪造业务数据**：未配置的服务明确标记「未配置」，不使用假登录、假新闻、假上传、假统计。
6. **迁移文件命名**：采用 14 位时间戳前缀，兼容 `supabase db push`；初始迁移已在线上执行，勿重复跑。
7. **免费优先**：GitHub + Supabase Free + Cloudflare R2/Workers + Vercel Hobby；注意 Supabase 免费项目闲置约 7 天会暂停，R2 激活需绑支付方式（额度内不扣费）。
8. **阶段 7 架构**：13 模块写操作统一收敛到 `runAdminAction()`，服务端 `getProfile()` + `isAdminProfile()` 二次校验，业务查询与写入全走 Cookie 客户端受 RLS 约束；`audit_logs` 每次写操作留痕；文件审核通知上传者时才用 `getSupabaseAdminClient()`（因 `notifications` 无管理员插入策略）。
9. **不伪造业务数据**：前台改为读取真实 `news_articles` / `resource_files`，空库时显示空态而非原型示例；`ingestion_control.summaryMode` 在服务端强制锁定 `rss_only`；超级管理员角色仅 `super_admin` 可授予。

---

## 四、待办（阻塞项）

### ✅ `.env.local` 4 个 Supabase 键已填好并保存（23:08 首次复核，2027-01-01 00:02 再次复核通过）
文件 `D:\DATA\Demo\workspace\NEXUS\.env.local`（`git check-ignore -v .env.local` 命中 `.gitignore:11`）中以下 4 行均非空（仅核对是否为空，未外显密钥值）：
```dotenv
NEXT_PUBLIC_SUPABASE_URL=          # 已填
NEXT_PUBLIC_SUPABASE_ANON_KEY=     # 已填
SUPABASE_SERVICE_ROLE_KEY=         # 已填
SUPABASE_DB_URL=                   # 已填（直连串）
```
- 23:11 已执行 `npm run typecheck` + `npm run build`（`Environments: .env.local`，24/24 路由 + Middleware 构建通过），并重启 `npx next start -H 127.0.0.1 -p 3000`；`/`、`/auth/login`、`/auth/register` 均 200，`/account`、`/messages`、`/admin` 未登录时 307 跳登录页，证明 `NEXT_PUBLIC_*` 已注入且中间件守卫生效。
- **密钥纪律**：仍不把密钥发在聊天、不提交到 Git；后续只按「是否为空」核对。

### ✅ `avatars` 桶迁移已完成并验证（23:16）
- 本机 `npm run db:migrate` 失败原因：`db.vwrrhpyhmwrdqehzkiru.supabase.co` 无 IPv4 A 记录、仅 IPv6 AAAA（`2600:1f16:...`）且本机 IPv6 `ENETUNREACH`；HTTPS REST 可达。
- 用户已在 Supabase SQL Editor 执行 `supabase/migrations/20261231225000_avatars_storage.sql`（23:14:47 GMT+8 创建）。
- API 验证结果：
  - `GET /storage/v1/bucket/avatars` → 200，`public=true`、`file_size_limit=2097152`、`allowed_mime_types=[image/png,image/jpeg,image/webp]`。
  - 公开读探测 `/storage/v1/object/public/avatars/__probe_nonexistent__.png` → `404 not_found`（说明公开读策略生效，非 403）。
  - 匿名写探测 `POST /storage/v1/object/avatars/...` → `403 new row violates row-level security policy`（说明 owner 写入策略生效）。未产生任何测试对象。
- 另以 Service Role 只读核对 `public` schema 17 张表全部 `200`；`/auth/v1/token?grant_type=password` 用不存在邮箱探测返回 `400 invalid_credentials`（Auth 连通正常）。注册页已显示「创建账户并发送验证邮件」，即 `isSupabaseConfigured() = true`。

### ✅ Supabase Auth URL Configuration（本地联调已完成；上线时还需加生产域名）
- 经 `/auth/v1/settings` 只读核对：`mailer_autoconfirm = false`（邮箱确认已开启）、`disable_signup = false`（注册未禁用）；Site URL / Redirect URLs 不在公开接口返回。
- 23:19 用户反馈当前 Dashboard 中 **Site URL = `http://localhost:3000`，Redirect URLs 为空**。本机 `http://localhost:3000` 与 `http://127.0.0.1:3000` 均可达（HTTP 200），但注册/找回密码会显式传 `emailRedirectTo` / `redirectTo`（`src/app/actions/auth.ts:94,154`），因此必须在 Redirect URLs 中显式加入对应回调地址，否则邮件链接会被 Supabase 拒绝。
- 建议保留 Site URL `http://localhost:3000`，在 Redirect URLs 添加四条：
  - `http://localhost:3000/auth/callback`
  - `http://localhost:3000/auth/reset-password`
  - `http://127.0.0.1:3000/auth/callback`
  - `http://127.0.0.1:3000/auth/reset-password`
- 23:21 用户反馈 4 条已添加，但新版 Dashboard 的 Redirect URLs 区域没有独立 Save 按钮（Site URL 才有）：Add URL 后即时生效；刷新 URL Configuration 页面确认条目仍在即表示已保存。随后用 `http://localhost:3000` 做浏览器联调（与 Site URL 一致）；若邮箱验证时报 `Redirect URL not allowed`，可补一条通配 `http://localhost:3000/**`。

### ✅ 真实注册 / 邮箱验证 / 登录联调已通过（23:28）
用户反馈登录成功；助手以 Service Role 只读核对：
- `auth.users` 共 1 人，`email_confirmed_at` 非空（邮箱验证成功），`user_metadata` 含 `username=yll`、`user_uid=13804817208`、头像 URL。
- `public.profiles` 自动由 `handle_new_auth_user` 触发器生成 1 行：`role=user`、`status=active`、`avatar_url` 可公开访问（HTTP 200 `image/png`）。`updated_at` 晚于 `created_at`，说明资料编辑链路也已走通。
- 匿名（anon key）读取 `public.profiles` 返回 0 行，RLS 阻断未授权读取生效。

- **已知小瑕疵（不阻塞）**：注册头像由服务端上传至 `avatars/pending/<uuid>.png`（`src/app/actions/auth.ts:88`），而资料编辑上传至 `avatars/<user.id>/<uuid>.png`；`pending/` 下的旧头像不受 owner RLS 管辖，后续可优化为验证后迁移或服务端清理。

### ✅ 站长提权与后台访问已验证（23:30）
- 用户反馈「可以进入后台」；Service Role 只读核对 `profiles`：`role=super_admin`、`status=active`（`updated_at` 15:29:30 UTC）。
- 未登录访问 `/admin` 仍 307 → `/auth/login?next=%2Fadmin`，权限守卫生效。
- 阶段 3 至此全部验收通过。

### ✅ 阶段 7：后台 13 模块真实 CRUD 已验收（23:42）
- `npm run typecheck` 0 错误，`npm run build` 11/11 动态路由 + Middleware 通过；服务已以新构建重启（`127.0.0.1:3000`）。
- 前台 `/`、`/resources` 返回 200 且显示真实空态；`/admin` 未登录 307 跳登录页；不存在的 `/news/<id>` 返回 404。
- 使用真实管理员会话（Service Role 生成 magiclink 换取 JWT，未改用户密码）端到端调用 `runAdminAction()` 验证：
  - `article.create` → 首页即时出现标题 → `article.update`（置顶）→ `article.delete` 清理；
  - `category.create/update/delete`、`source.create/update/delete`、`announcement.create/update/delete`、`setting.save`（`site_identity`、`ranking_weights`）、`user.update`（同角色幂等）、`file.review`（含上传者通知）、`report.update` 全部返回 `ok:true`；
  - 未登录调用后台 Server Action 被 middleware 307 拦截；服务端还有 `isAdminProfile()` 二次校验。
- 探测数据已全部清理：当前 `news_articles=0`、`news_categories=8`、`profiles=1`、`site_settings=4`；`audit_logs` 保留 17 条真实联调审计记录（审计日志不删改）。

### ✅ 阶段 4：RSS 自动采集已实现并本地跑通（23:57）
- 新增 `workers/news-collector/src/{collector,index}.ts`、`wrangler.toml`、`scripts/{seed-sources,collect-news}.mjs`，依赖 `fast-xml-parser` 与本地代理用 `undici`；`package.json` 新增 `collect` / `collect:dry` / `collector:deploy`。
- 8 个合规公开 RSS 源已登记（少数派、爱范儿、IT之家、小众软件、BBC 国际/财经/文娱/科学），`news_sources` 全部启用。
- 首次真实采集：抓取 110 条 → 入库 **104 条**（6 条源内重复）；二次采集：抓取 110 条 → 新增 0 条、去重 110 条；`ingestion_jobs` 记录每次成功/抓取/入库/去重计数；首页与 `/news/<id>` 实测展示真实新闻与原文链接。
- `site_settings.ingestion_control` 已设为 `globalPaused=false`、`summaryMode=rss_only`（服务端锁定，不调用 AI）。
- 架构决定：Worker 直接通过 Supabase REST（Service Role Key 仅存 Worker Secrets）读写，不经 Next.js 内部接口；`COLLECTOR_INTERNAL_SECRET` 仅用于手动触发入口。

### 其他未完成项
- 聊天真实 Supabase Realtime（阶段 6）、R2 文件传输（阶段 5）、安全审计与备份（阶段 8 剩余项）未开始。
- **定时采集已部署**：`nexus-news-collector` 已部署到 Cloudflare Workers，Cron `*/15 * * * *`，3 个 Secrets（`SUPABASE_URL`、`SUPABASE_SERVICE_ROLE_KEY`、`COLLECTOR_INTERNAL_SECRET`）已设置；批量 upsert 修复后手动触发 8 源全部成功。
- 阶段 5 接入 R2 前，后台「文件管理」仅能管理元数据/审核/删除记录，不能实际上传或下载文件内容。

---

## 五、下一步要做什么（按顺序，不自动开始）

1. ✅ 用户已填好并保存 `.env.local` 4 个键，助手已复核非空、重新构建并重启服务（见第四节）。
2. ✅ 用户已在 SQL Editor 执行 `avatars` 桶迁移，助手已通过 Storage API 验证桶配置与 RLS 策略生效（见第四节）。
3. ✅ Supabase → Authentication → URL Configuration：Site URL `http://localhost:3000`，Redirect URLs 已添加四条 localhost/127.0.0.1 的 callback 与 reset-password 地址（无需单独 Save，刷新页面可确认留存）；Confirm email 开启（`mailer_autoconfirm=false`）。
4. ✅ 浏览器真实联调已通过（注册 → 邮箱验证 → 登录 → 资料编辑），服务端核对见第四节。
5. ✅ 站长提权与 `/admin` 访问已由用户完成并验证（见第四节）。
6. ✅ 阶段 7 已完成并验收（见第四节）。
7. **【上线已完成 —— 2027-01-01】**
   - **改用 Netlify（Vercel 注册不接受 +86 手机号）**：生产站点 `https://nexus-platform-2027.netlify.app`，Netlify 站点 ID `8f6c83b5-643c-45ce-8782-8f60368de34e`；仓库 `https://github.com/YuLinLin7/nexus-platform`（为解除 Netlify 免费版私有仓库贡献者验证，已按用户确认改为公开，跟踪文件无真实密钥）。Next.js Runtime v5.16.13 由根目录 `netlify.toml` 启用；仅配置 3 个环境变量（`NEXT_PUBLIC_SUPABASE_URL`、`NEXT_PUBLIC_SUPABASE_ANON_KEY`、`SUPABASE_SERVICE_ROLE_KEY`），**未带 `SUPABASE_DB_URL`**；站点 SSO 访问保护已关闭。
   - **Cloudflare Workers 定时采集已部署**：`nexus-news-collector`（`https://nexus-news-collector.bilibiliblade.workers.dev`），Cron `*/15 * * * *`，3 个 Secrets 已设置。`collector.ts` 已改为每源批量 upsert，规避 Workers Free 50 次子请求/调用上限；实测 8 源全部成功。
   - **前端体验优化（2027-01-01 19:30）**：
     - 侧边栏收起时并排网格每行 4 张（主区放宽至 `max-w-7xl`），展开时缩回 3 张；由 `NewsShell` 的 `data-sidebar-collapsed` + `globals.css` 媒体查询驱动（原先 `useContext` 在 Provider 外层读取导致四列不生效）。手机端并排视图改为 2 列，列表模式保持单列。
     - 点击新闻立即显示顶部进度条，新增 `src/app/news/[id]/loading.tsx` 骨架屏；`getArticleById()` 改为单次关联查询（原 4 次请求）。
     - 详情页容器从 `max-w-3xl` 放宽到 `max-w-6xl` 铺满宽度，正文完整展示（有正文展示正文，无正文完整展示 RSS 摘要并提示原文链接），图片失败自动回退到分类 SVG（`ArticleImage`）。
     - **图片与正文补全**：`collector.ts` 从 RSS 的 `media:content`/`enclosure`/正文首图提取封面（不增加 Worker 子请求）；`scripts/enrich-articles.mjs` 从原文页提取 `og:image` 与正文段落回填历史文章。当前 145 条中 143 条真实封面图、141 条正文，其余保留分类 SVG 与摘要。顶部过时「阶段 2 UI 开发中」横幅已改为真实上线状态。
     - **注册 413 修复（2027-01-01 19:40）**：`next.config.ts` 设置 `experimental.serverActions.bodySizeLimit = "4mb"`（默认 1 MB，携带 ≤2 MB 头像的注册表单超限会报 `Body exceeded 1 MB limit` / digest `907927033`）；注册页增加提交异常兜底提示。
     - **首页导航提速（2027-01-01 19:55）**：首页从 `force-dynamic` 改为 `revalidate = 60`（ISR 静态缓存）；`getPublishedArticles()` 改服务端单次关联查询、列表字段不再取 `body_content`（首页 HTML 920 KB → 194 KB）；`middleware` 对公开页面跳过 Supabase `getUser()` 跨洋校验；同时修复匿名访客读不到 `news_sources`（RLS 仅管理员可读）导致来源名显示「外部来源」的问题。
   - **端到端验证通过**：`/` `/auth/login` `/auth/register` `/resources` 200，`/admin` 未登录 307 跳登录页，不存在新闻 404，首页显示真实新闻、详情页 200。
   - **生产 Supabase Auth 回调白名单已确认**：Site URL 改为 `https://nexus-platform-2027.netlify.app`，Redirect URLs 追加 `https://nexus-platform-2027.netlify.app/auth/callback` 与 `/auth/reset-password`（保留 localhost 四条）；用户已在 Dashboard 刷新确认留存。生产 Auth 密码登录链路连通（400 invalid_credentials 探测）。真实注册邮件联调当时被 Supabase `429 over_email_send_rate_limit` 挡住，未创建测试账号，可在限流窗口恢复后复验。
   - **可选（非上线阻塞）**：阶段 5 R2 文件直传（需激活 R2 并绑支付方式）、阶段 6 聊天 Realtime、阶段 8 安全审计与备份。
8. **【下一步具体做什么】**
   - 可选：待 Supabase 邮件速率限制恢复后，用真实邮箱在生产站完成一次注册/邮箱验证联调。
   - 若继续功能：在阶段 6（聊天真实 Realtime）、阶段 5（R2 文件直传）、阶段 8（安全审计/备份）中选择一项。
   - 在本机继续抓新新闻：`cd D:\DATA\Demo\workspace\NEXUS && npm run collect`（依赖 `site_settings.ingestion_control.globalPaused=false` 与 `fetch_interval_minutes`；强制立即抓用 `npm run collect -- --force`）。

---

## 六、怎么运行和验证

### 本地运行
```powershell
cd D:\DATA\Demo\workspace\NEXUS
npm install
#  填好 .env.local 后：
npm run typecheck
npm run build
npx next start -H 127.0.0.1 -p 3000
# 或开发模式：npm run dev
```
访问：
- 首页 `http://127.0.0.1:3000/`
- 登录 `http://127.0.0.1:3000/auth/login`
- 注册 `http://127.0.0.1:3000/auth/register`
- 用户中心 `http://127.0.0.1:3000/account`
- 私信对话 `http://127.0.0.1:3000/messages`
- 站长后台 `http://127.0.0.1:3000/admin`

### 构建与页面验证（已通过）
- `npm run typecheck`：0 错误（含 `workers/news-collector/src/*.ts`）
- `npm run build`：阶段 3 为 24/24 路由 + Middleware；阶段 7/4 改为动态数据后为 **11/11 动态路由 + Middleware** 构建通过。
- 阶段 2 无头浏览器实测桌面 1280×800 与移动 390×844：**零控制台错误、无横向溢出**；并排/列表切换、左侧私信入口、头像未读红点、发送消息交互正常。
- 当前服务：`/` `/resources` `/auth/login` `/auth/register` 200；`/account` `/messages` `/admin` 未登录 307 → `/auth/login`；不存在的 `/news/<id>` 404；首页与详情页展示 104 条真实 RSS 新闻。

### 线上数据库验证 SQL（Supabase SQL Editor）
```sql
-- 17 张表
select table_name from information_schema.tables
where table_schema = 'public' order by table_name;

-- 全部应 rowsecurity = true
select tablename, rowsecurity from pg_tables
where schemaname = 'public' order by tablename;

-- Realtime 应包含 chat_messages、chat_threads
select tablename from pg_publication_tables where pubname = 'supabase_realtime';

-- avatars 桶迁移完成后应返回 1 行
select id, public, file_size_limit from storage.buckets where id = 'avatars';
```

### 安全检查
- `git check-ignore -v .env.local` 应命中 `.gitignore`；提交前不在 `.env.local` 或源码中出现 `sb_secret_`、`sb_publishable_` 或真实数据库连接串。
