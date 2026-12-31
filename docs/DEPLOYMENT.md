# NEXUS 部署、备份与恢复文档

> 本文档面向 Phase 8 生产部署与日常运维。在未填入真实环境变量前，所有第三方服务均视为**未配置状态**。

## 1. 部署前准备（外部免费账号）

| 服务 | 注册地址 | 用途 | 免费额度要点（2026） |
| --- | --- | --- | --- |
| **GitHub** | https://github.com/signup | 代码仓库与自动部署 | 私有仓库免费 |
| **Supabase** | https://supabase.com/dashboard/signup | PostgreSQL、Auth、Realtime 私聊 | 2 个活跃项目、500 MB 数据库、50,000 MAU、Realtime 200 并发连接 / 200 万条消息/月；**闲置约 7 天会自动暂停**，需定期访问或升级 Pro |
| **Cloudflare** | https://dash.cloudflare.com/sign-up | R2 私有文件存储 + Workers 定时采集 | R2 10 GB 存储 / 月且免出站流量（**激活 R2 需绑定支付方式，额度内不扣费**）；Workers 10 万请求/天 |
| **Vercel** | https://vercel.com/signup | Next.js 前端托管（最简单） | Hobby 免费，支持自动从 GitHub 部署 |
| **Resend**（可选） | https://resend.com/signup | 自定义SMTP，提升注册验证邮件送达率 | 免费额度 3,000 封/月 |
| **Upstash / Turnstile**（可选） | https://upstash.com、Cloudflare Turnstile | 速率限制与验证码 | 均有免费额度 |

> 头像放在 Supabase Storage（单张 ≤2 MB，免费版单文件上限 50 MB）；APK/EXE/ZIP 等大文件（管理员上限 500 MB）走 Cloudflare R2，**不存入数据库**。

### 具体操作步骤

1. **GitHub**：创建私有仓库 `NEXUS`，在 `D:\DATA\Demo\workspace\NEXUS` 执行：
   ```bash
   git init
   git add .
   git commit -m "NEXUS phase 2 + chat preview"
   git remote add origin https://github.com/<你的用户名>/NEXUS.git
   git branch -M main
   git push -u origin main
   ```
   确认 `.gitignore` 已排除 `.env.local`、`node_modules`、`.next`（若缺失请补上）。
2. **Supabase**：新建项目（建议 Singapore / Tokyo 区域）→ 记录 `Project URL`、`anon public key`、`service_role secret key`（仅服务端使用）→ 在 **SQL Editor** 粘贴并执行 `supabase/migrations/20261231222500_initial_schema.sql`（其中已包含 `chat_*` 表 RLS 与 Realtime 发布）。
3. **Cloudflare R2**：R2 Object Storage → Activate R2 → Create bucket（如 `nexus-resources-private`，**Public Access 保持关闭**）→ Manage R2 API Tokens → 新建仅授权该 Bucket 的 Token，记录 Account ID / Access Key ID / Secret Access Key。
4. **Cloudflare Workers**（阶段 4 采集器）：稍后部署 `workers/news-collector` 并配置 Cron 触发与 `COLLECTOR_INTERNAL_SECRET`。
5. **Vercel**：Add New → Project → 导入 GitHub 仓库 → Environment Variables 填入 `.env.example` 中的真实值（公开变量用 `NEXT_PUBLIC_` 前缀，密钥类只填在服务端）→ Deploy，获得 `https://<项目名>.vercel.app`。

## 2. 数据库初始化与迁移

### 方式 A（推荐）：一条命令直连迁移，无需 CLI 下载、无需 Docker、无需 SQL Editor

1. 在 `D:\DATA\Demo\workspace\NEXUS` 复制 `.env.example` 为 `.env.local`，填入：
   - `NEXT_PUBLIC_SUPABASE_URL`（Project URL）
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`（Publishable key，`sb_publishable_...`）
   - `SUPABASE_SERVICE_ROLE_KEY`（Secret key，`sb_secret_...`，仅服务端）
   - `SUPABASE_DB_URL`（Dashboard → Connect → Direct connection 的 `postgresql://...` 字符串，仅本机脚本使用）
2. 执行：
   ```powershell
   npm run db:migrate
   ```
   脚本 `scripts/apply-migration.mjs` 从 `.env.local` 读取连接串，执行 `supabase/migrations/20261231222500_initial_schema.sql`，并列出 `public` schema 全部表；任何报错会原样打印，便于定位。

### 方式 B：Supabase CLI 直连字符串推送（需能下载 CLI 二进制）

```powershell
Get-Content .env.local | Where-Object { $_ -match '^[A-Za-z_][A-Za-z0-9_]*=' } | ForEach-Object {
  $k, $v = $_ -split '=', 2
  [Environment]::SetEnvironmentVariable($k, $v.Trim(), 'Process')
}
npx supabase db push --db-url $env:SUPABASE_DB_URL --dry-run
npx supabase db push --db-url $env:SUPABASE_DB_URL
```
迁移文件名已使用 14 位时间戳前缀，符合 CLI 要求。

### 方式 C：Supabase SQL Editor 手工执行

将 `supabase/migrations/20261231222500_initial_schema.sql` 内容粘贴到 Supabase Dashboard → SQL Editor 并运行（**只执行一次**，且不要选中部分内容；`create policy` 无 `if not exists`，重复执行会报策略已存在）。

随后再执行 `supabase/migrations/20261231225000_avatars_storage.sql` 创建 `avatars` 头像存储桶（注册必填头像依赖该桶）。

> **重要**：`NEXT_PUBLIC_*` 变量在 `next build` 时写入客户端产物。填入 `.env.local` 后必须**重新执行 `npm run build` 并重启服务**，真实登录才会生效。

### 执行后看不到表的排查

在 SQL Editor 运行以下诊断查询：
```sql
select table_schema, table_name
from information_schema.tables
where table_schema = 'public'
order by table_name;
```
- 返回 17 张表 → 迁移已成功，请确认 Supabase 左侧项目与 Table Editor 的 schema 为 `public`。
- 返回 0 行 → 整段 SQL 因某条语句报错而回滚；查看 SQL Editor 底部 **Messages/Error** 的具体报错，或直接用 `npm run db:migrate` 获取完整错误信息。常见原因：只执行了选中片段、项目处于暂停状态、或选错了项目。

初始化站长账号（安全方式）：
1. 通过网站正常注册流程完成站长邮箱注册与**邮箱验证**。
2. 在 Supabase SQL Editor 中**手工执行一次**提权 SQL（严禁在公开接口中提供提权）：
   ```sql
   update public.profiles
   set role = 'super_admin'
   where email = '替换为你的真实站长邮箱';
   ```
3. 验证完成后刷新网站，即可从用户头像菜单看到后台入口并访问 `/admin`。

## 3. Supabase Realtime 与 Auth 配置清单

- **Auth -> URL Configuration**：设置 `Site URL` 为生产域名，并添加 `/auth/callback` 至 Redirect URLs。
- **Auth -> Email**：开启 `Confirm email`（强制邮箱验证）；生产环境建议绑定 Resend/SMTP 提升送达率。
- **Database -> Replication**：`20261231222500_initial_schema.sql` 已把 `public.chat_messages` 与 `public.chat_threads` 加入 `supabase_realtime` 发布；请仅在控制台确认这两个表开启，避免无谓消息配额消耗。
- **Storage**：如启用头像上传，创建公开只读的 `avatars` Bucket（单文件 ≤2 MB、仅图片类型），上传写操作由服务端鉴权后签发。

## 4. 数据库备份与恢复方案

免费版 Supabase 提供有限的快照保护，因此建议启用 **GitHub Actions 每日加密逻辑备份**：

### 备份策略（Phase 8 配置）
- **频率**：每日 UTC 02:00 自动执行 `pg_dump --format=custom --no-owner --no-acl`。
- **加密**：使用 `openssl enc -aes-256-cbc -pbkdf2` 加密（密钥保存在 GitHub Secrets `BACKUP_ENCRYPTION_KEY`）。
- **存储**：上传至独立的私有 R2 备份 Bucket 或保留 30 天的 GitHub Actions Artifact。
- **文件元数据一致性**：R2 对象桶开启版本或定期清单导出；删除文件前先进入 `archived` 软删除窗口（如 7 天）再物理清理。

### 恢复步骤
1. 下载对应日期的加密备份文件 `nexus-YYYYMMDD.dump.enc`。
2. 本地解密：
   ```bash
   openssl enc -d -aes-256-cbc -pbkdf2 -in nexus-YYYYMMDD.dump.enc -out nexus.dump
   ```
3. 先在**临时恢复库**验证表行数与关键记录（`profiles`, `news_articles`, `resource_files`, `site_settings`）：
   ```bash
   pg_restore --clean --if-exists --no-owner --no-acl -d "$RESTORE_DATABASE_URL" nexus.dump
   ```
4. 验证无误后再切换生产连接串，并立即在 `/admin/logs` 记录恢复事件。

## 5. 上线前安全检查清单

- [ ] 前端构建产物中检索不到 `SUPABASE_SERVICE_ROLE_KEY`、`R2_SECRET_ACCESS_KEY`、`COLLECTOR_INTERNAL_SECRET`。
- [ ] 普通账号直接请求 `/admin` 与 `/api/admin/*` 均返回 `403`。
- [ ] 普通账号尝试通过 Supabase REST 修改自身 `profiles.role` 被数据库触发器拒绝。
- [ ] 未审核文件（`review_status != 'approved'`）无法生成下载签名 URL。
- [ ] 上传伪造扩展名文件（如 `.txt` 改名为 `.pdf`）被魔数校验拦截。
- [ ] 私聊第三方账号无法读取他人会话与消息。
- [ ] 所有后台高危操作（删新闻、删文件、封禁用户、改权重、暂停采集）均弹出二次确认并产生 `audit_logs`。
