# NEXUS 系统架构与详细设计文档

> 版本：v1.0（阶段 1 设计评审稿）  
> 目标：在不突破免费套餐额度的前提下，构建一个**安全、职责分离、模块化且可持续扩展**的新闻资讯与数字资源共享平台。

---

## 1. 项目总体架构设计

NEXUS 采用**“前端展示层 + 服务端 BFF API 层 + 数据与实时层 + 私有对象存储层 + 异步定时采集层”**五层职责分离架构：

```mermaid
flowchart LR
  User["桌面/平板/手机浏览器"] --> NextApp["Next.js App Router (Vercel 免费版)"]
  Admin["站长浏览器 (/admin)"] --> NextApp

  subgraph NextLayer["NEXUS Web 与服务端 API (职责分离)"]
    NextApp --> SSR["RSC / SSR 页面渲染"]
    NextApp --> API["Route Handlers / Server Actions<br/>(服务端鉴权 / 魔数校验 / 审计日志)"]
  end

  API -->|"Anon/Service Role (仅服务端)"| SupaPG["Supabase PostgreSQL<br/>(业务数据 + RLS 行级安全)"]
  User -->|"HTTPS JWT"| SupaAuth["Supabase Auth<br/>(邮箱注册 / 验证 / 找回密码)"]
  User -->|"WebSocket Realtime"| SupaRT["Supabase Realtime<br/>(一对一私聊实时推送)"]

  API -->|"S3 Presigned PUT / GET (短时效)"| R2["Cloudflare R2 私有存储桶<br/>(APK/IPA/EXE/ZIP/RAR/PDF)"]
  User -->|"预签名直传/下载 (不经过 DB)"| R2

  Cron["Cloudflare Workers Cron Triggers<br/>(每 15/30/60 分钟定时调度)"] -->|"RSS / 官方公开 API"| Sources["外部合规公开新闻源"]
  Cron -->|"HMAC/Secret 签名写入"| API
  Cron -.->|"可选：保留原文链接"| AI["AI 摘要 API (可插拔)"]

  GitHub["GitHub 仓库 + GitHub Actions"] -->|"CI/CD + 定时逻辑备份"| NextApp
  GitHub -.->|"每日 pg_dump 加密归档"| Backup["备份存储 (私有 R2/Artifacts)"]
```

### 关键设计原则
- **文件上传策略**：当前阶段**仅开放管理员上传权限**；默认/普通用户单文件上限 **100 MB**，管理员单文件上限 **500 MB**。
- **新闻采集策略**：阶段 4 优先并仅使用**原始 RSS 摘要**（零 AI 额外成本），保留 `AI_SUMMARY_API_KEY` 可选扩展接口。
- **布局定位**：前台**以新闻图文流为主**（标题 + 封面图 + 简介 + 无限滚动续读），点击卡片进入站内详情页阅读并在最底部显示原文链接；其他功能（分类、资源中心、用户中心、后台入口）收拢于**左侧可收起边栏**。
1. **职责彻底分离**：Next.js 负责 UI 与受控 BFF 鉴权；Supabase 负责结构化数据、认证与私聊实时通信；Cloudflare R2 负责大文件二进制存储；Cloudflare Workers 负责定时 RSS/API 新闻采集与失败重试。
2. **文件绝不入库**：PostgreSQL 仅存元数据（文件名、真实 MIME、SHA-256 哈希、大小、版本、R2 对象键、审核状态）；二进制文件走 R2 预签名 URL 直传与授权下载，且**未经审核（`approved`）的文件拒绝签发公开下载 URL**。
3. **服务端零信任鉴权**：普通用户永远无法通过客户端参数修改 `role` 或访问 `/admin`；管理员所有敏感操作在 Route Handler / Server Action 中双重校验 `profiles.role IN ('admin','super_admin')` 并写入 `audit_logs`。
4. **采集合规与可控**：仅支持 RSS/Atom 订阅与官方/公开授权 API；严格遵循 `robots.txt`、请求频率限制与指数退避重试；绝不绕过登录、付费墙或反爬限制。

---

## 2. 数据库 ER 关系设计

完整可执行 SQL 定义见 [20261231222500_initial_schema.sql](../supabase/migrations/20261231222500_initial_schema.sql)。核心实体关系如下：

```mermaid
erDiagram
  PROFILES {
    uuid id PK "关联 auth.users.id"
    text email "唯一邮箱"
    text nickname "昵称"
    text avatar_url "头像 URL"
    text bio "个人简介"
    text role "user | admin | super_admin"
    text status "active | suspended | banned"
    timestamptz created_at
  }

  NEWS_CATEGORIES {
    uuid id PK
    text slug UK "world, tech, finance..."
    text name "分类名"
    numeric weight "分类权重 (后台可调)"
    int sort_order "展示顺序"
    boolean is_enabled
  }

  NEWS_SOURCES {
    uuid id PK
    text name "来源名称"
    text source_type "rss | atom | api"
    text endpoint_url "订阅/API 地址"
    uuid default_category_id FK
    numeric credibility_score "来源可信度 0~100"
    int fetch_interval_minutes "采集周期(分钟)"
    boolean is_enabled "启用/停用"
    timestamptz last_fetched_at
  }

  NEWS_ARTICLES {
    uuid id PK
    uuid source_id FK
    uuid category_id FK
    text url_hash UK "SHA-256 去重键"
    text title "标题"
    text summary "原始 RSS 摘要"
    text body_content "站内阅读正文"
    text origin_type "rss | api | admin_manual"
    text original_url "原文链接(外部采集必填)"
    text cover_url "封面图"
    timestamptz published_at "发布时间"
    numeric heat_score "可验证热度分"
    numeric composite_score "综合权重分"
    boolean is_pinned "人工置顶"
    int pin_priority "置顶优先级"
    text status "published | hidden | draft"
  }

  INGESTION_JOBS {
    uuid id PK
    uuid source_id FK
    text status "running | success | failed | paused"
    int fetched_count
    int inserted_count
    int deduplicated_count
    int retry_count
    text error_message
    timestamptz started_at
    timestamptz finished_at
  }

  NEWS_BOOKMARKS {
    uuid user_id PK,FK
    uuid article_id PK,FK
    timestamptz created_at
  }

  READING_HISTORY {
    uuid user_id PK,FK
    uuid article_id PK,FK
    timestamptz last_read_at
    int read_count
  }

  RESOURCE_FILES {
    uuid id PK
    uuid uploader_id FK
    text category "android | ios | windows | archive | docs | other"
    text title "资源标题"
    text file_name "原始文件名"
    text file_ext "apk|ipa|exe|zip|rar|pdf"
    text detected_mime "服务端魔数检测 MIME"
    bigint file_size_bytes
    text sha256_hash "完整性校验"
    text r2_object_key UK "私有存储键"
    text version "版本号"
    text changelog "更新说明"
    text review_status "pending | approved | rejected | archived"
    uuid reviewed_by FK
    timestamptz reviewed_at
    int download_count
    timestamptz created_at
  }

  FILE_DOWNLOAD_LOGS {
    uuid id PK
    uuid file_id FK
    uuid user_id FK
    timestamptz downloaded_at
  }

  CHAT_THREADS {
    uuid id PK
    uuid user_a_id FK
    uuid user_b_id FK
    timestamptz last_message_at
  }

  CHAT_MESSAGES {
    uuid id PK
    uuid thread_id FK
    uuid sender_id FK
    text body "消息文本(防XSS转义)"
    timestamptz read_at "已读时间"
    timestamptz created_at
  }

  USER_BLOCKS {
    uuid blocker_id PK,FK
    uuid blocked_id PK,FK
    timestamptz created_at
  }

  CHAT_REPORTS {
    uuid id PK
    uuid reporter_id FK
    uuid reported_user_id FK
    uuid message_id FK
    text reason
    text status "open | reviewing | resolved | dismissed"
    uuid handled_by FK
    timestamptz created_at
  }

  ANNOUNCEMENTS {
    uuid id PK
    text title
    text content
    boolean is_active
    timestamptz starts_at
    timestamptz ends_at
  }

  NOTIFICATIONS {
    uuid id PK
    uuid user_id FK
    text type "system | review | chat | announcement"
    text title
    text content
    boolean is_read
    timestamptz created_at
  }

  SITE_SETTINGS {
    text key PK
    jsonb value
    text description
    uuid updated_by FK
    timestamptz updated_at
  }

  AUDIT_LOGS {
    uuid id PK
    uuid actor_id FK
    text action "如 source.toggle / file.approve"
    text target_type
    text target_id
    jsonb metadata
    timestamptz created_at
  }

  NEWS_CATEGORIES ||--o{ NEWS_ARTICLES : classifies
  NEWS_SOURCES ||--o{ NEWS_ARTICLES : publishes
  NEWS_SOURCES ||--o{ INGESTION_JOBS : executes
  PROFILES ||--o{ NEWS_BOOKMARKS : saves
  NEWS_ARTICLES ||--o{ NEWS_BOOKMARKS : bookmarked_by
  PROFILES ||--o{ READING_HISTORY : reads
  NEWS_ARTICLES ||--o{ READING_HISTORY : read_by
  PROFILES ||--o{ RESOURCE_FILES : uploads
  RESOURCE_FILES ||--o{ FILE_DOWNLOAD_LOGS : downloaded_as
  PROFILES ||--o{ FILE_DOWNLOAD_LOGS : downloads
  PROFILES ||--o{ CHAT_THREADS : participates
  CHAT_THREADS ||--o{ CHAT_MESSAGES : contains
  PROFILES ||--o{ CHAT_MESSAGES : sends
  PROFILES ||--o{ USER_BLOCKS : blocks
  PROFILES ||--o{ CHAT_REPORTS : reports
  PROFILES ||--o{ NOTIFICATIONS : receives
  PROFILES ||--o{ AUDIT_LOGS : performs
```

### 扩展预留表/字段说明
- `news_articles.extra_meta (jsonb)`：预留给后续 **AI 新闻分析、自动翻译多语言标题/摘要**。
- `resource_files.version_group_id (uuid)`：预留给后续 **文件多版本历史管理**。
- `profiles.role`：已预留 `super_admin` / `admin` / `moderator` 演进空间（当前默认启用 `user` 与 `admin`）。
- 后续新增 **用户评论 (`comments`)、用户关注 (`user_follows`)、RSS/关键词订阅 (`subscriptions`)、对外只读 API Key (`api_keys`)** 可直接外键挂载到 `profiles` 与 `news_articles`，无需改动既有主表。

---

## 3. 网站页面结构设计（路由规划）

### 前台公开与登录用户路由
| 路由 | 页面名称 | 核心功能 | 访问权限 |
| --- | --- | --- | --- |
| `/` | 首页 | 左侧可收起功能边栏（新闻首页 / 文件资源中心 / 私信对话 / 用户中心 / 站长后台，不含新闻频道）、全局新闻搜索、图文新闻流（并排/列表切换）、分类筛选、综合/最新/热门排序、向下滚动加载、站内阅读、头像未读小红点 | 公开 |
| `/news` | 新闻中心 | 8 大分类筛选（国际政治/科技/财经/影视娱乐/社会/科学/游戏/其他）、最新/热门排序、关键词搜索、分页 | 公开 |
| `/news/[id]` | 新闻详情 | 标题、摘要、来源可信度、发布时间、原文链接、收藏、自动记入阅读历史、相关推荐 | 公开（收藏/历史需登录） |
| `/resources` | 文件资源中心 | 格式筛选（APK/IPA/EXE/ZIP/RAR/PDF）、分类、搜索、上传入口（需登录）、审核状态展示（仅 `approved` 可公开下载） | 公开浏览 / 登录上传 |
| `/resources/[id]` | 文件详情 | 大小、版本、SHA-256、上传时间、更新说明、下载次数、上传者、审核状态、安全授权下载 | 公开（审核通过可下载） |
| `/auth/login` | 登录 | 邮箱 + 密码登录、Turnstile 防护（可选） | 游客 |
| `/auth/register` | 注册 | 邮箱注册、必填头像、用户名（3~20 位唯一）、11 位纯数字 ID（唯一）、密码强度校验、邮箱验证流程 | 游客 |
| `/auth/forgot-password` | 找回密码 | 发送重置邮件与重设密码 | 游客 |
| `/account` | 用户中心 | 个人资料、修改昵称与头像、我的收藏、阅读历史、我的上传、我的下载、消息通知 | 登录用户 |
| `/messages` | 一对一私聊（本地预览模式） | 入口位于左侧边栏「用户中心」上方；当前使用 `ChatAdapter` 的 `localChatAdapter` 在浏览器本地保存会话，支持未读计数、头像小红点、已读回执、屏蔽与举报（均标注非真实消息）；阶段 6 接入 Supabase Realtime 并替换为 `SupabaseChatAdapter` | 预览模式公开 / 正式版需登录 |

### 站长管理后台路由（严格隔离）
所有 `/admin/*` 路由均经 Next.js Middleware + 服务端 Layout + API 三层权限校验。

| 路由 | 模块 | 核心功能 |
| --- | --- | --- |
| `/admin` | 数据统计总览 | 核心指标、采集健康度、待审核队列、系统服务连接状态 |
| `/admin/news` | 新闻管理 | 列表筛选、人工置顶/取消置顶、修改分类、下架/发布、编辑摘要标注 |
| `/admin/sources` | 新闻来源管理 | 添加/编辑/删除/启用/停用 RSS 或官方 API 来源、可信度权重、采集频率 |
| `/admin/categories` | 新闻分类管理 | 分类增改、排序、启停与分类权重调整 |
| `/admin/weights` | 新闻权重管理 | 可视化调整权重因子（无需改代码），实时预览排序得分变化 |
| `/admin/ingestion` | 自动采集任务管理 | 查看采集任务日志、失败重试、手动触发单源采集、一键暂停/恢复自动采集 |
| `/admin/users` | 用户管理 | 用户查询、状态封禁/解封、权限查看（禁止误降级唯一站长） |
| `/admin/files` | 文件管理 | 全部文件检索、容量统计、下架与删除（含 R2 同步清理） |
| `/admin/files/review` | 文件审核 | 待审队列、魔数/SHA-256 核验信息、通过/驳回原因填写 |
| `/admin/reports` | 私聊举报管理 | 举报单审核、处置记录（忽略/警告/封禁）、严格遵守隐私最小化展示 |
| `/admin/announcements` | 网站公告管理 | 站内横幅/弹窗公告发布、有效期、启停控制 |
| `/admin/settings` | 网站基础设置 | 站名、公告开关、上传上限、允许格式、维护模式、采集全局开关 |
| `/admin/logs` | 系统日志 | 管理员操作审计日志、异常记录、筛选导出 |

---

## 4. 新闻综合权重排序算法

算法实现已抽离为纯函数 [src/lib/ranking.ts](../src/lib/ranking.ts)，所有系数均存储于 `site_settings.ranking_weights` 与 `news_categories.weight` / `news_sources.credibility_score`，**站长可在后台动态调整，无需修改代码**：

$$\text{CompositeScore} = W_{\text{cat}} \cdot \text{CategoryWeight} + W_{\text{src}} \cdot \text{Credibility} + W_{\text{time}} \cdot e^{-\lambda \cdot \text{AgeHours}} \cdot 100 + W_{\text{heat}} \cdot \text{HeatScore} + \text{PinBoost}$$

- **人工置顶优先**：`is_pinned = true` 的新闻按 `pin_priority` 降序固定置顶于对应视图。
- **可验证热度**：`HeatScore` 仅由站内可验证行为（真实阅读去重数、收藏数、外链点击数）与官方来源明确返回的热度指标合成，杜绝编造热度。
- **时间衰减**：默认半衰期可配置（如 24h），保证时效新闻与高可信深度资讯之间平衡。

---

## 5. 安全架构要点

1. **三层鉴权**：前端 UI 隐藏入口仅作体验优化；真正的防线在 Next.js Server Component/Route Handler 鉴权 + PostgreSQL **RLS 行级安全策略**。
2. **禁止自我提权**：`profiles` 表设置 `BEFORE UPDATE` 触发器，普通用户即使直接调用 Supabase REST API 尝试更新 `role` 或 `status`，数据库层也会直接拒绝。
3. **文件上传五重校验**：
   - 前端格式与大小预提示；
   - 服务端检查扩展名白名单与 `MAX_UPLOAD_SIZE_BYTES`；
   - 服务端校验文件头 **Magic Bytes（魔数）**（防止 `.php` / 恶意脚本伪装成 `.pdf` / `.zip`）；
   - 计算并记录 SHA-256 哈希；
   - 状态强制置为 `pending`，**审核前绝不签发公开下载 URL**。
4. **私聊严格隔离**：RLS 策略限定只有 `chat_threads.user_a_id = auth.uid()` 或 `user_b_id = auth.uid()` 可读写该会话消息；被屏蔽用户无法继续发送消息；管理员处理举报时仅可查看与该举报单关联的上下文片段并留存审计日志。
5. **Web 安全防护**：React 默认转义防 XSS、参数化查询防 SQL 注入、SameSite Cookie + Origin 校验防 CSRF、CSP 安全响应头、高危管理操作强制**二次确认弹窗**并写入 `audit_logs`。

---

## 6. 技术选型与免费部署方案

| 层级 | 选型 | 选择理由 | 免费额度（参考，以官方最新为准） |
| --- | --- | --- | --- |
| **前端 + BFF** | Next.js 15 + TypeScript + Tailwind CSS | SSR SEO 友好、前后端一体化、模块化清晰 | Vercel Hobby 免费托管 |
| **数据库** | Supabase PostgreSQL | 完整关系型数据库、RLS 行级安全、自带迁移与备份接口 | 500MB DB（不存大文件非常充足） |
| **身份验证** | Supabase Auth | 邮箱注册、验证、重置密码开箱即用 | 50,000 MAU 免费额度 |
| **私聊实时通信** | Supabase Realtime | 基于 Postgres Changes / Broadcast，无需自建 WS 服务器 | 200 并发连接 / 200 万条消息/月 |
| **文件存储** | Cloudflare R2 | 兼容 S3 API、**零出站流量费**（非常适合文件下载站） | 10GB 存储 / 100 万次 A 类 / 1000 万次 B 类/月 |
| **定时采集器** | Cloudflare Workers + Cron Triggers | 边缘无服务器、天然支持 Cron 定时触发、与主站解耦 | 每天 10 万次请求 |
| **代码托管与 CI/CD** | GitHub | 自动部署预览、GitHub Actions 定时数据库逻辑备份 | 公共/私有仓库基础免费 |
| **邮件通知（可选）** | Resend | 与 Next.js 集成极简，提升验证邮件送达率 | 3,000 封/月免费 |

> 免费套餐边界提醒：若未来流量或文件总量超过 R2 10GB 或 Supabase 500MB，可直接平滑升级对应单项，无需重构代码。
