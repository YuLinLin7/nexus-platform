import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  DbArticle,
  DbCategory,
  DbProfile,
  DbResourceFile,
  DbSource,
} from "@/lib/admin/types";
import type { NewsArticle, ResourceFile, SupportedFileExt } from "@/types/nexus";

function mapArticle(
  row: DbArticle,
  categories: Map<string, DbCategory>,
  sources: Map<string, DbSource>,
): NewsArticle {
  const cat = categories.get(row.category_id);
  const src = row.source_id ? sources.get(row.source_id) : undefined;
  const categorySlug = cat?.slug ?? "other";
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    bodyContent: String(row.body_content || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean),
    summaryType: row.summary_type,
    originType: row.origin_type,
    categorySlug,
    categoryName: cat?.name ?? "未分类",
    sourceName: src?.name ?? (row.origin_type === "admin_manual" ? "NEXUS 站长发布" : "外部来源"),
    credibilityScore: row.origin_type === "admin_manual" ? 100 : Number(src?.credibility_score ?? 70),
    coverUrl: row.cover_url || `/covers/${categorySlug}.svg`,
    originalUrl: row.original_url,
    publishedAt: row.published_at,
    heatScore: Number(row.heat_score ?? 0),
    compositeScore: Number(row.composite_score ?? 0),
    isPinned: row.is_pinned,
    pinPriority: row.pin_priority,
    status: row.status,
  };
}

function mapFile(row: DbResourceFile, profiles: Map<string, DbProfile>): ResourceFile {
  return {
    id: row.id,
    title: row.title,
    fileName: row.file_name,
    fileExt: row.file_ext as SupportedFileExt,
    category: row.category,
    fileSizeBytes: Number(row.file_size_bytes),
    version: row.version,
    changelog: row.changelog || row.description || "",
    uploaderName: profiles.get(row.uploader_id)?.nickname ?? "管理员",
    reviewStatus: row.review_status,
    downloadCount: row.download_count,
    sha256Prefix: row.sha256_hash.slice(0, 12),
    uploadedAt: row.created_at,
  };
}

async function loadLookups() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const [catRes, srcRes, profRes] = await Promise.all([
    supabase.from("news_categories").select("*").limit(200),
    supabase.from("news_sources").select("*").limit(200),
    supabase.from("profiles").select("id, nickname").limit(200),
  ]);
  return {
    supabase,
    categories: new Map(((catRes.data ?? []) as DbCategory[]).map((c) => [c.id, c])),
    sources: new Map(((srcRes.data ?? []) as DbSource[]).map((s) => [s.id, s])),
    profiles: new Map(((profRes.data ?? []) as DbProfile[]).map((p) => [p.id, p])),
  };
}

export async function getPublishedArticles(): Promise<NewsArticle[]> {
  const ctx = await loadLookups();
  if (!ctx) return [];
  const { data } = await ctx.supabase
    .from("news_articles")
    .select("*")
    .eq("status", "published")
    .order("is_pinned", { ascending: false })
    .order("published_at", { ascending: false })
    .limit(200);
  return ((data ?? []) as DbArticle[]).map((row) =>
    mapArticle(row, ctx.categories, ctx.sources),
  );
}

export async function getArticleById(id: string): Promise<NewsArticle | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  // 单次关联查询替代 4 次串行/并行请求，缩短详情页冷启动等待
  const { data } = await supabase
    .from("news_articles")
    .select("*, news_categories(*), news_sources(*)")
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const row = data as DbArticle & {
    news_categories?: DbCategory | null;
    news_sources?: DbSource | null;
  };
  if (row.status !== "published") return null;
  const categories = new Map<string, DbCategory>(
    row.news_categories ? [[row.news_categories.id, row.news_categories]] : [],
  );
  const sources = new Map<string, DbSource>(
    row.news_sources ? [[row.news_sources.id, row.news_sources]] : [],
  );
  return mapArticle(row, categories, sources);
}

export async function getApprovedFiles(): Promise<ResourceFile[]> {
  const ctx = await loadLookups();
  if (!ctx) return [];
  const { data } = await ctx.supabase
    .from("resource_files")
    .select("*")
    .eq("review_status", "approved")
    .order("created_at", { ascending: false })
    .limit(200);
  return ((data ?? []) as DbResourceFile[]).map((row) => mapFile(row, ctx.profiles));
}
