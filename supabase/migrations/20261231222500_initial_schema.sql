-- ============================================================================
-- NEXUS 初始数据库迁移脚本 (20261231222500_initial_schema.sql)
-- 数据库：Supabase PostgreSQL 15+
-- 原则：不包含任何虚假新闻、虚假用户或虚假统计数据；仅初始化基础分类与默认设置。
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 0. 通用辅助函数
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. 用户资料表 profiles（关联 auth.users，严禁前端修改 role / status）
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique,
  username text not null unique check (char_length(username) between 3 and 20),
  user_uid char(11) not null unique check (user_uid ~ '^[0-9]{11}$'),
  nickname text not null default 'NEXUS 用户',
  avatar_url text not null check (char_length(avatar_url) > 0),
  bio text not null default '',
  role text not null default 'user' check (role in ('user', 'moderator', 'admin', 'super_admin')),
  status text not null default 'active' check (status in ('active', 'suspended', 'banned')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 安全触发器：防止普通用户通过任何客户端 API 修改自己的 role 或 status
create or replace function public.prevent_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_role text;
begin
  if auth.role() = 'service_role' then
    return new;
  end if;

  select role into actor_role from public.profiles where id = auth.uid();

  if (new.role is distinct from old.role or new.status is distinct from old.status) then
    if actor_role is null or actor_role not in ('admin', 'super_admin') then
      raise exception 'Forbidden: only administrators can modify role or status';
    end if;
    if new.role = 'super_admin' and actor_role <> 'super_admin' then
      raise exception 'Forbidden: only super_admin can assign super_admin role';
    end if;
  end if;

  return new;
end;
$$;

create trigger trg_profiles_prevent_escalation
  before update on public.profiles
  for each row execute function public.prevent_privilege_escalation();

-- 管理员判定辅助函数（供 RLS 策略调用）
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role in ('admin', 'super_admin')
      and status = 'active'
  );
$$;

-- 新用户注册后自动创建 profile（强校验头像、用户名、11位纯数字 user_uid）
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_username text;
  v_user_uid text;
  v_avatar_url text;
begin
  v_username := nullif(trim(coalesce(new.raw_user_meta_data->>'username', '')), '');
  v_user_uid := nullif(trim(coalesce(new.raw_user_meta_data->>'user_uid', '')), '');
  v_avatar_url := nullif(trim(coalesce(new.raw_user_meta_data->>'avatar_url', '')), '');

  if v_username is null or char_length(v_username) not between 3 and 20 then
    raise exception 'Registration requires a username (3-20 chars)';
  end if;
  if v_user_uid is null or v_user_uid !~ '^[0-9]{11}$' then
    raise exception 'Registration requires an exact 11-digit numeric user_uid';
  end if;
  if v_avatar_url is null then
    raise exception 'Registration requires an avatar_url';
  end if;

  insert into public.profiles (id, email, username, user_uid, nickname, avatar_url)
  values (
    new.id,
    new.email,
    v_username,
    v_user_uid,
    coalesce(nullif(new.raw_user_meta_data->>'nickname', ''), v_username),
    v_avatar_url
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ----------------------------------------------------------------------------
-- 2. 新闻分类 news_categories
-- ----------------------------------------------------------------------------
create table if not exists public.news_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null unique,
  description text not null default '',
  weight numeric(5,2) not null default 1.00 check (weight >= 0 and weight <= 10),
  sort_order integer not null default 100,
  is_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_news_categories_updated_at
  before update on public.news_categories
  for each row execute function public.set_updated_at();

-- 初始化 8 大基础分类（仅分类字典，非假新闻数据）
insert into public.news_categories (slug, name, description, weight, sort_order) values
  ('world',         '国际政治', '全球外交、地缘局势与国际组织动态', 1.20, 10),
  ('tech',          '科技',     '人工智能、软件工程、芯片与消费电子', 1.40, 20),
  ('finance',       '财经',     '宏观经济、市场趋势与商业观察',       1.15, 30),
  ('entertainment', '影视娱乐', '电影、剧集、音乐与文化行业动态',     0.95, 40),
  ('society',       '社会',     '公共事务、民生议题与城市观察',       1.00, 50),
  ('science',       '科学',     '前沿研究、航天探索与自然科学',       1.25, 60),
  ('gaming',        '游戏',     '主机、PC、独立游戏与产业新闻',       0.95, 70),
  ('other',         '其他',     '未归入上述领域的综合资讯',           0.80, 80)
on conflict (slug) do nothing;

-- ----------------------------------------------------------------------------
-- 3. 新闻来源 news_sources
-- ----------------------------------------------------------------------------
create table if not exists public.news_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  source_type text not null check (source_type in ('rss', 'atom', 'api')),
  endpoint_url text not null,
  default_category_id uuid references public.news_categories(id) on delete set null,
  credibility_score numeric(5,2) not null default 70.00 check (credibility_score >= 0 and credibility_score <= 100),
  fetch_interval_minutes integer not null default 30 check (fetch_interval_minutes >= 5 and fetch_interval_minutes <= 1440),
  is_enabled boolean not null default false,
  compliance_note text not null default '仅限公开 RSS/官方授权 API',
  last_fetched_at timestamptz,
  last_status text not null default 'idle' check (last_status in ('idle', 'ok', 'error', 'paused')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_news_sources_updated_at
  before update on public.news_sources
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. 新闻文章 news_articles
-- ----------------------------------------------------------------------------
create table if not exists public.news_articles (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references public.news_sources(id) on delete set null,
  category_id uuid not null references public.news_categories(id) on delete restrict,
  url_hash text not null unique,
  title text not null,
  summary text not null default '',
  body_content text not null default '', -- 站内浏览正文（支持 Markdown/安全渲染，管理员可发布原创或整理稿件）
  summary_type text not null default 'source' check (summary_type in ('source', 'ai_verified')),
  origin_type text not null default 'rss' check (origin_type in ('rss', 'api', 'admin_manual')),
  author_id uuid references public.profiles(id) on delete set null,
  original_url text, -- 采集新闻必填原文链接；管理员原创发布可为空
  cover_url text,
  published_at timestamptz not null default now(),
  view_count integer not null default 0,
  bookmark_count integer not null default 0,
  heat_score numeric(8,2) not null default 0,
  composite_score numeric(8,2) not null default 0,
  is_pinned boolean not null default false,
  pin_priority integer not null default 0,
  status text not null default 'published' check (status in ('draft', 'published', 'hidden')),
  extra_meta jsonb not null default '{}'::jsonb, -- 预留 AI 分析、翻译结果等扩展字段
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_news_articles_category_published
  on public.news_articles(category_id, published_at desc) where status = 'published';
create index if not exists idx_news_articles_ranking
  on public.news_articles(is_pinned desc, pin_priority desc, composite_score desc, published_at desc)
  where status = 'published';

create trigger trg_news_articles_updated_at
  before update on public.news_articles
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. 自动采集任务日志 ingestion_jobs
-- ----------------------------------------------------------------------------
create table if not exists public.ingestion_jobs (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references public.news_sources(id) on delete cascade,
  status text not null check (status in ('queued', 'running', 'success', 'failed', 'paused')),
  fetched_count integer not null default 0,
  inserted_count integer not null default 0,
  deduplicated_count integer not null default 0,
  retry_count integer not null default 0,
  error_message text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists idx_ingestion_jobs_started_at on public.ingestion_jobs(started_at desc);

-- ----------------------------------------------------------------------------
-- 6. 新闻收藏与阅读历史
-- ----------------------------------------------------------------------------
create table if not exists public.news_bookmarks (
  user_id uuid not null references public.profiles(id) on delete cascade,
  article_id uuid not null references public.news_articles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, article_id)
);

create table if not exists public.reading_history (
  user_id uuid not null references public.profiles(id) on delete cascade,
  article_id uuid not null references public.news_articles(id) on delete cascade,
  read_count integer not null default 1,
  last_read_at timestamptz not null default now(),
  primary key (user_id, article_id)
);

-- ----------------------------------------------------------------------------
-- 7. 数字资源文件 resource_files 与下载记录
-- ----------------------------------------------------------------------------
create table if not exists public.resource_files (
  id uuid primary key default gen_random_uuid(),
  uploader_id uuid not null references public.profiles(id) on delete restrict,
  version_group_id uuid, -- 预留多版本管理
  category text not null check (category in ('android', 'ios', 'windows', 'archive', 'docs', 'other')),
  title text not null,
  description text not null default '',
  file_name text not null,
  file_ext text not null check (file_ext in ('apk', 'ipa', 'exe', 'zip', 'rar', 'pdf')),
  detected_mime text not null,
  file_size_bytes bigint not null check (file_size_bytes > 0),
  sha256_hash text not null,
  r2_object_key text not null unique,
  version text not null default '1.0.0',
  changelog text not null default '',
  review_status text not null default 'pending' check (review_status in ('pending', 'approved', 'rejected', 'archived')),
  review_note text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  download_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_resource_files_review_status
  on public.resource_files(review_status, created_at desc);
create index if not exists idx_resource_files_uploader
  on public.resource_files(uploader_id, created_at desc);

create trigger trg_resource_files_updated_at
  before update on public.resource_files
  for each row execute function public.set_updated_at();

create table if not exists public.file_download_logs (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references public.resource_files(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  downloaded_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 8. 低调一对一私聊、屏蔽与举报
-- ----------------------------------------------------------------------------
create table if not exists public.chat_threads (
  id uuid primary key default gen_random_uuid(),
  user_a_id uuid not null references public.profiles(id) on delete cascade,
  user_b_id uuid not null references public.profiles(id) on delete cascade,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (user_a_id <> user_b_id),
  unique (user_a_id, user_b_id)
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.chat_threads(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_messages_thread_created
  on public.chat_messages(thread_id, created_at asc);

create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table if not exists public.chat_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_user_id uuid not null references public.profiles(id) on delete cascade,
  message_id uuid references public.chat_messages(id) on delete set null,
  reason text not null check (char_length(reason) between 4 and 1000),
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  resolution_note text,
  handled_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_chat_reports_updated_at
  before update on public.chat_reports
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. 公告、通知、站点设置与系统审计日志
-- ----------------------------------------------------------------------------
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  content text not null,
  level text not null default 'info' check (level in ('info', 'warning', 'maintenance')),
  is_active boolean not null default false,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('system', 'review', 'chat', 'announcement')),
  title text not null,
  content text not null default '',
  link_url text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null,
  description text not null default '',
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.site_settings (key, value, description) values
  ('site_identity', '{"name":"NEXUS","tagline":"个人新闻资讯与数字资源共享平台","maintenanceMode":false}', '站点基础信息与维护模式'),
  ('ranking_weights', '{"categoryWeight":0.25,"credibilityWeight":0.25,"freshnessWeight":0.30,"heatWeight":0.20,"halfLifeHours":24}', '新闻综合权重排序参数'),
  ('ingestion_control', '{"globalPaused":true,"defaultIntervalMinutes":30,"maxRetries":3,"summaryMode":"rss_only"}', '自动新闻采集任务全局开关（阶段 4 仅使用原始 RSS 摘要）'),
  ('upload_policy', '{"adminOnlyUpload":true,"userMaxSizeBytes":104857600,"adminMaxSizeBytes":524288000,"allowedExtensions":["apk","ipa","exe","zip","rar","pdf"],"requireManualReview":true}', '文件上传安全策略（当前仅管理员可上传；普通上限 100MB，管理员上限 500MB）')
on conflict (key) do nothing;

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  target_type text not null,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created_at on public.audit_logs(created_at desc);

-- ----------------------------------------------------------------------------
-- 10. 行级安全策略 (RLS)
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.news_categories enable row level security;
alter table public.news_sources enable row level security;
alter table public.news_articles enable row level security;
alter table public.ingestion_jobs enable row level security;
alter table public.news_bookmarks enable row level security;
alter table public.reading_history enable row level security;
alter table public.resource_files enable row level security;
alter table public.file_download_logs enable row level security;
alter table public.chat_threads enable row level security;
alter table public.chat_messages enable row level security;
alter table public.user_blocks enable row level security;
alter table public.chat_reports enable row level security;
alter table public.announcements enable row level security;
alter table public.notifications enable row level security;
alter table public.site_settings enable row level security;
alter table public.audit_logs enable row level security;

-- profiles：本人与管理员可读，仅本人可改非特权字段（role/status 由触发器锁定）
create policy "profiles_select_self_or_admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());
create policy "profiles_update_self_or_admin" on public.profiles
  for update using (id = auth.uid() or public.is_admin());

-- news_categories & news_articles：公开读取启用/已发布内容，仅管理员可写
create policy "categories_public_read" on public.news_categories
  for select using (is_enabled = true or public.is_admin());
create policy "categories_admin_all" on public.news_categories
  for all using (public.is_admin()) with check (public.is_admin());

create policy "articles_public_read" on public.news_articles
  for select using (status = 'published' or public.is_admin());
create policy "articles_admin_all" on public.news_articles
  for all using (public.is_admin()) with check (public.is_admin());

-- news_sources & ingestion_jobs & audit_logs & site_settings：仅管理员
create policy "sources_admin_all" on public.news_sources
  for all using (public.is_admin()) with check (public.is_admin());
create policy "ingestion_jobs_admin_all" on public.ingestion_jobs
  for all using (public.is_admin()) with check (public.is_admin());
create policy "audit_logs_admin_read" on public.audit_logs
  for select using (public.is_admin());
create policy "audit_logs_admin_insert" on public.audit_logs
  for insert with check (public.is_admin());
create policy "site_settings_admin_all" on public.site_settings
  for all using (public.is_admin()) with check (public.is_admin());

-- bookmarks & reading_history：仅本人
create policy "bookmarks_owner_all" on public.news_bookmarks
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "history_owner_all" on public.reading_history
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- resource_files：仅 approved 公开可见；目前仅开放管理员上传权限；删除仅限管理员或上传者
create policy "files_public_approved_or_owner_or_admin" on public.resource_files
  for select using (review_status = 'approved' or uploader_id = auth.uid() or public.is_admin());
create policy "files_admin_only_insert" on public.resource_files
  for insert with check (public.is_admin() and uploader_id = auth.uid());
create policy "files_owner_delete_own" on public.resource_files
  for delete using (uploader_id = auth.uid() or public.is_admin());
create policy "files_admin_update" on public.resource_files
  for update using (public.is_admin()) with check (public.is_admin());

create policy "download_logs_owner_or_admin" on public.file_download_logs
  for select using (user_id = auth.uid() or public.is_admin());

-- chat_threads & chat_messages：仅聊天参与者可访问（绝不向第三方公开）
create policy "threads_participant_select" on public.chat_threads
  for select using (user_a_id = auth.uid() or user_b_id = auth.uid());
create policy "threads_participant_insert" on public.chat_threads
  for insert with check (user_a_id = auth.uid() or user_b_id = auth.uid());

create policy "messages_participant_select" on public.chat_messages
  for select using (
    exists (
      select 1 from public.chat_threads t
      where t.id = thread_id
        and (t.user_a_id = auth.uid() or t.user_b_id = auth.uid())
    )
  );
create policy "messages_participant_insert" on public.chat_messages
  for insert with check (
    sender_id = auth.uid()
    and exists (
      select 1 from public.chat_threads t
      where t.id = thread_id
        and (t.user_a_id = auth.uid() or t.user_b_id = auth.uid())
    )
    and not exists (
      select 1 from public.user_blocks b
      join public.chat_threads t on t.id = thread_id
      where b.blocker_id = case when t.user_a_id = auth.uid() then t.user_b_id else t.user_a_id end
        and b.blocked_id = auth.uid()
    )
  );
create policy "messages_recipient_mark_read" on public.chat_messages
  for update using (
    sender_id <> auth.uid()
    and exists (
      select 1 from public.chat_threads t
      where t.id = thread_id
        and (t.user_a_id = auth.uid() or t.user_b_id = auth.uid())
    )
  );

-- user_blocks：仅本人管理
create policy "blocks_owner_all" on public.user_blocks
  for all using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

-- chat_reports：举报人可创建/查看自己举报；仅管理员可处置
create policy "reports_reporter_insert" on public.chat_reports
  for insert with check (reporter_id = auth.uid());
create policy "reports_reporter_or_admin_select" on public.chat_reports
  for select using (reporter_id = auth.uid() or public.is_admin());
create policy "reports_admin_update" on public.chat_reports
  for update using (public.is_admin()) with check (public.is_admin());

-- announcements & notifications
create policy "announcements_public_active" on public.announcements
  for select using (is_active = true or public.is_admin());
create policy "announcements_admin_all" on public.announcements
  for all using (public.is_admin()) with check (public.is_admin());

create policy "notifications_owner_read_update" on public.notifications
  for select using (user_id = auth.uid());
create policy "notifications_owner_update" on public.notifications
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 10. Supabase Realtime 发布（仅会话与消息表，受上述 RLS 严格保护）
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'chat_messages'
    ) then
      alter publication supabase_realtime add table public.chat_messages;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'chat_threads'
    ) then
      alter publication supabase_realtime add table public.chat_threads;
    end if;
  end if;
end $$;
