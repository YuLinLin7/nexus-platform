import "server-only";

import { createSupabaseServerClient, getServerServiceStatus } from "@/lib/supabase/server";
import type {
  AdminSnapshot,
  DbAnnouncement,
  DbArticle,
  DbAuditLog,
  DbCategory,
  DbChatReport,
  DbIngestionJob,
  DbProfile,
  DbResourceFile,
  DbSetting,
  DbSource,
} from "@/lib/admin/types";

export const EMPTY_ADMIN_SNAPSHOT: AdminSnapshot = {
  stats: {
    publishedArticles: 0,
    enabledSources: 0,
    totalUsers: 0,
    pendingReports: 0,
    pendingFiles: 0,
    totalFiles: 0,
    totalDownloads: 0,
    auditCount: 0,
  },
  serviceStatus: getServerServiceStatus(),
  categories: [],
  sources: [],
  articles: [],
  ingestionJobs: [],
  profiles: [],
  files: [],
  reports: [],
  announcements: [],
  settings: [],
  auditLogs: [],
};

/** 在管理员会话下读取 13 个模块的真实数据；全部查询受 PostgreSQL RLS 约束 */
export async function getAdminSnapshot(): Promise<AdminSnapshot> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return EMPTY_ADMIN_SNAPSHOT;

  const [
    categoriesRes,
    sourcesRes,
    articlesRes,
    jobsRes,
    profilesRes,
    filesRes,
    reportsRes,
    announcementsRes,
    settingsRes,
    logsRes,
  ] = await Promise.all([
    supabase.from("news_categories").select("*").order("sort_order").order("name").limit(200),
    supabase.from("news_sources").select("*").order("created_at", { ascending: false }).limit(200),
    supabase
      .from("news_articles")
      .select("*")
      .order("is_pinned", { ascending: false })
      .order("published_at", { ascending: false })
      .limit(200),
    supabase.from("ingestion_jobs").select("*").order("started_at", { ascending: false }).limit(100),
    supabase.from("profiles").select("*").order("created_at", { ascending: false }).limit(200),
    supabase.from("resource_files").select("*").order("created_at", { ascending: false }).limit(200),
    supabase.from("chat_reports").select("*").order("created_at", { ascending: false }).limit(200),
    supabase.from("announcements").select("*").order("created_at", { ascending: false }).limit(200),
    supabase.from("site_settings").select("*").order("key").limit(100),
    supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(100),
  ]);

  const categories = (categoriesRes.data ?? []) as DbCategory[];
  const sources = (sourcesRes.data ?? []) as DbSource[];
  const articles = (articlesRes.data ?? []) as DbArticle[];
  const ingestionJobs = (jobsRes.data ?? []) as DbIngestionJob[];
  const profiles = (profilesRes.data ?? []) as DbProfile[];
  const files = (filesRes.data ?? []) as DbResourceFile[];
  const reports = (reportsRes.data ?? []) as DbChatReport[];
  const announcements = (announcementsRes.data ?? []) as DbAnnouncement[];
  const settings = (settingsRes.data ?? []) as DbSetting[];
  const auditLogs = (logsRes.data ?? []) as DbAuditLog[];

  return {
    stats: {
      publishedArticles: articles.filter((a) => a.status === "published").length,
      enabledSources: sources.filter((s) => s.is_enabled).length,
      totalUsers: profiles.length,
      pendingReports: reports.filter((r) => r.status === "open" || r.status === "reviewing").length,
      pendingFiles: files.filter((f) => f.review_status === "pending").length,
      totalFiles: files.length,
      totalDownloads: files.reduce((sum, f) => sum + Number(f.download_count || 0), 0),
      auditCount: auditLogs.length,
    },
    serviceStatus: getServerServiceStatus(),
    categories,
    sources,
    articles,
    ingestionJobs,
    profiles,
    files,
    reports,
    announcements,
    settings,
    auditLogs,
  };
}
