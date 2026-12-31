# NEXUS 项目交接说明书（HANDOFF）

> **交接时间**：2026-12-31 22:57（GMT+8）
> **当前状态**：**阶段 3（真实 Supabase Auth 接入）已完成并通过构建验证，按要求暂停；不启动阶段 4 及后续开发。**
> **项目根目录**：`D:\DATA\Demo\workspace\NEXUS`（后续编辑均在此目录）
> **本地预览**：`http://127.0.0.1:3000`（当前已启动）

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

---

## 三、关键决定

1. **职责分离**：Next.js 负责 UI 与服务端动作；Supabase 负责 PostgreSQL / Auth / Realtime；Cloudflare R2 负责大文件对象存储；Cloudflare Workers 负责定时 RSS 采集。大文件不入库，密钥只走环境变量。
2. **权限最小化**：Service Role Key 仅 `src/lib/supabase/server.ts` 的服务端函数使用；`getSupabaseAdminClient()` 仅供服务端上传头像等受信任操作；前端只拿 `NEXT_PUBLIC_` 公开变量。
3. **防提权**：`profiles.role` / `status` 由 `prevent_privilege_escalation` 触发器锁定，管理员后台由 middleware + 服务端双重校验。
4. **聊天先做本地预览适配器**：`ChatAdapter` 接口预留，当前 `localChatAdapter` 仅存 localStorage 并明确标注非真实消息；阶段 6 替换为 `SupabaseChatAdapter` 即可接入 Realtime，页面与侧边栏无需重写。
5. **不伪造业务数据**：未配置的服务明确标记「未配置」，不使用假登录、假新闻、假上传、假统计。
6. **迁移文件命名**：采用 14 位时间戳前缀，兼容 `supabase db push`；初始迁移已在线上执行，勿重复跑。
7. **免费优先**：GitHub + Supabase Free + Cloudflare R2/Workers + Vercel Hobby；注意 Supabase 免费项目闲置约 7 天会暂停，R2 激活需绑支付方式（额度内不扣费）。

---

## 四、待办（阻塞项）

### ⚠️ `.env.local` 中 4 个 Supabase 键仍为空
文件 `D:\DATA\Demo\workspace\NEXUS\.env.local` 已创建（复制自 `.env.example`，已被 `.gitignore` 忽略），但以下 4 行**当前全部为空**：
```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_DB_URL=
```
- **影响**：`isSupabaseConfigured()` 返回 `false`，站点停留在「未配置 / UI 预览」模式，真实注册与登录不可用；不填写密钥就不会创建账号或上传头像。
- **处理**：由用户本人从 Supabase Dashboard → Settings → API 复制 Project URL、Publishable key（`sb_publishable_...`）、Secret key（`sb_secret_...`）填入前 3 行；`SUPABASE_DB_URL` 仅 CLI 直连迁移需要（初始迁移已完成，可留空）。**密钥不要发在聊天或提交到 Git。**

### 其他未完成项
- `supabase/migrations/20261231225000_avatars_storage.sql`（`avatars` 桶）尚未在线上执行，注册上传头像前必须执行。
- Supabase Auth URL Configuration 尚未设置 Site URL / Redirect URLs，Confirm email 需确认开启。
- 站长账号尚未注册与提权。
- 聊天真实 Supabase Realtime、新闻采集（阶段 4）、R2 文件传输（阶段 5）、后台 13 模块真实 CRUD（阶段 7）均未开始。

---

## 五、下一步要做什么（按顺序，不自动开始）

1. 用户填好 `.env.local` 前 3 个键并保存。
2. 在 Supabase SQL Editor 执行 `supabase/migrations/20261231225000_avatars_storage.sql`。
3. Supabase → Authentication → URL Configuration：Site URL 设 `http://127.0.0.1:3000`，Redirect URLs 加入 `http://127.0.0.1:3000/auth/callback`；开启 Confirm email。
4. **重新构建并重启**（`NEXT_PUBLIC_*` 在 build 时注入客户端）：
   ```powershell
   npm run build
   npx next start -H 127.0.0.1 -p 3000
   ```
5. 真实联调：注册 → 邮箱验证 → 登录 → 个人资料编辑；在 SQL Editor 执行一次提权：
   ```sql
   update public.profiles set role = 'super_admin' where email = '你的站长邮箱';
   ```
   再确认 `/admin` 可访问、普通用户访问 `/admin` 被重定向到 `/`。
6. 联调通过后，再按用户确认进入下一阶段（建议：聊天切到真实 Supabase Realtime，或阶段 4 RSS 采集）。

---

## 六、怎么运行和验证

### 本地运行
```powershell
cd D:\DATA\Demo\workspace\NEXUS
npm install
#  filled .env.local 后：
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
- `npm run typecheck`：0 错误
- `npm run build`：**24/24 路由 + Middleware** 构建通过
- 所有页面 HTTP 200；无头浏览器实测桌面 1280×800 与移动 390×844：**零控制台错误、无横向溢出**；并排/列表切换、左侧私信入口、头像未读红点、发送消息交互正常。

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
```

### 安全检查
- `git check-ignore -v .env.local` 应命中 `.gitignore`；提交前不在 `.env.local` 或源码中出现 `sb_secret_`、`sb_publishable_` 或真实数据库连接串。
