import "server-only";

import { createSupabaseServerClient, getSupabaseAdminClient } from "@/lib/supabase/server";
import type {
  DbArticle,
  DbCategory,
  DbProfile,
  DbResourceFile,
  DbSource,
} from "@/lib/admin/types";
import type { NewsArticle, ResourceFile, SupportedFileExt } from "@/types/nexus";

type SourceLite = { name: string; credibility_score: number };

interface ArticleRelationsRow {
  id: string;
  title: string;
  summary: string;
  body_content?: string | null;
  summary_type: DbArticle["summary_type"];
  origin_type: DbArticle["origin_type"];
  category_id: string;
  source_id: string | null;
  cover_url: string | null;
  original_url: string | null;
  published_at: string;
  heat_score: number;
  composite_score: number;
  is_pinned: boolean;
  pin_priority: number;
  status: DbArticle["status"];
  news_categories?: DbCategory | DbCategory[] | null;
  news_sources?: SourceLite | SourceLite[] | null;
}

function firstOf<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function mapWithRelations(row: ArticleRelationsRow): NewsArticle {
  const cat = firstOf(row.news_categories);
  const src = firstOf(row.news_sources);
  const categories = new Map<string, DbCategory>(cat ? [[cat.id, cat]] : []);
  const sources = new Map<string, SourceLite>(src && row.source_id ? [[row.source_id, src]] : []);
  return mapArticle(row as unknown as DbArticle, categories, sources);
}

function mapArticle(
  row: DbArticle,
  categories: Map<string, DbCategory>,
  sources: Map<string, SourceLite>,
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
  // 服务端受信任读取公开新闻：单次关联查询、不取 body_content，避免首页 HTML 膨胀到近 1MB
  const supabase = getSupabaseAdminClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("news_articles")
    .select(
      "id,title,summary,summary_type,origin_type,category_id,source_id,cover_url,original_url,published_at,heat_score,composite_score,is_pinned,pin_priority,status,news_categories(*),news_sources(name,credibility_score)",
    )
    .eq("status", "published")
    .order("is_pinned", { ascending: false })
    .order("published_at", { ascending: false })
    .limit(200);
  return ((data ?? []) as unknown as ArticleRelationsRow[]).map((row) => {
    const article = mapWithRelations(row);
    // 列表卡片只展示两行摘要，截断后显著减小首屏 RSC 体积；详情页仍读取完整摘要
    const summary =
      article.summary.length > 180 ? `${article.summary.slice(0, 180)}…` : article.summary;
    return { ...article, summary };
  });
}

export async function getArticleById(id: string): Promise<NewsArticle | null> {
  // 单次关联查询，同时绕过 news_sources 仅管理员可读的 RLS，让访客也能看到来源名
  const supabase = getSupabaseAdminClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("news_articles")
    .select("*, news_categories(*), news_sources(name,credibility_score)")
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const row = data as unknown as ArticleRelationsRow;
  if (row.status !== "published") return null;
  return mapWithRelations(row);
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
