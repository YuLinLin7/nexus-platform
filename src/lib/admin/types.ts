import type { ServiceStatusItem } from "@/types/nexus";

export interface AdminIdentity {
  id: string;
  email: string | null;
  nickname: string;
  role: "user" | "moderator" | "admin" | "super_admin";
  avatar_url: string;
}

/** 从 site_settings 行中安全读取设置值并填充默认值 */
export function getSettingValue<T extends object>(
  settings: Pick<DbSetting, "key" | "value">[],
  key: string,
  fallback: T,
): T {
  const row = settings.find((s) => s.key === key);
  return row?.value ? ({ ...fallback, ...row.value } as T) : fallback;
}

export interface DbCategory {
  id: string;
  slug: string;
  name: string;
  description: string;
  weight: number;
  sort_order: number;
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface DbSource {
  id: string;
  name: string;
  source_type: "rss" | "atom" | "api";
  endpoint_url: string;
  default_category_id: string | null;
  credibility_score: number;
  fetch_interval_minutes: number;
  is_enabled: boolean;
  compliance_note: string;
  last_fetched_at: string | null;
  last_status: "idle" | "ok" | "error" | "paused";
  created_at: string;
  updated_at: string;
}

export interface DbArticle {
  id: string;
  source_id: string | null;
  category_id: string;
  url_hash: string;
  title: string;
  summary: string;
  body_content: string;
  summary_type: "source" | "ai_verified";
  origin_type: "rss" | "api" | "admin_manual";
  author_id: string | null;
  original_url: string | null;
  cover_url: string | null;
  published_at: string;
  view_count: number;
  bookmark_count: number;
  heat_score: number;
  composite_score: number;
  is_pinned: boolean;
  pin_priority: number;
  status: "draft" | "published" | "hidden";
  extra_meta: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface DbIngestionJob {
  id: string;
  source_id: string | null;
  status: "queued" | "running" | "success" | "failed" | "paused";
  fetched_count: number;
  inserted_count: number;
  deduplicated_count: number;
  retry_count: number;
  error_message: string | null;
  started_at: string;
  finished_at: string | null;
}

export interface DbProfile {
  id: string;
  email: string | null;
  username: string;
  user_uid: string;
  nickname: string;
  avatar_url: string;
  bio: string;
  role: "user" | "moderator" | "admin" | "super_admin";
  status: "active" | "suspended" | "banned";
  created_at: string;
  updated_at: string;
}

export interface DbResourceFile {
  id: string;
  uploader_id: string;
  category: "android" | "ios" | "windows" | "archive" | "docs" | "other";
  title: string;
  description: string;
  file_name: string;
  file_ext: string;
  detected_mime: string;
  file_size_bytes: number;
  sha256_hash: string;
  r2_object_key: string;
  version: string;
  changelog: string;
  review_status: "pending" | "approved" | "rejected" | "archived";
  review_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  download_count: number;
  created_at: string;
  updated_at: string;
}

export interface DbChatReport {
  id: string;
  reporter_id: string;
  reported_user_id: string;
  message_id: string | null;
  reason: string;
  status: "open" | "reviewing" | "resolved" | "dismissed";
  resolution_note: string | null;
  handled_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DbAnnouncement {
  id: string;
  title: string;
  content: string;
  level: "info" | "warning" | "maintenance";
  is_active: boolean;
  starts_at: string;
  ends_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DbSetting {
  key: string;
  value: Record<string, unknown>;
  description: string;
  updated_by: string | null;
  updated_at: string;
}

export interface DbAuditLog {
  id: string;
  actor_id: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AdminSnapshot {
  stats: {
    publishedArticles: number;
    enabledSources: number;
    totalUsers: number;
    pendingReports: number;
    pendingFiles: number;
    totalFiles: number;
    totalDownloads: number;
    auditCount: number;
  };
  serviceStatus: ServiceStatusItem[];
  categories: DbCategory[];
  sources: DbSource[];
  articles: DbArticle[];
  ingestionJobs: DbIngestionJob[];
  profiles: DbProfile[];
  files: DbResourceFile[];
  reports: DbChatReport[];
  announcements: DbAnnouncement[];
  settings: DbSetting[];
  auditLogs: DbAuditLog[];
}
