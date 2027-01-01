import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Bookmark, Clock, ExternalLink, ShieldCheck } from "lucide-react";
import { NewsShell } from "@/components/layout/NewsShell";
import { ArticleImage } from "@/components/news/ArticleImage";
import { getArticleById } from "@/lib/public-data";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

// 文章详情内容入库后不变，缓存 5 分钟以减少 Netlify 函数调用
export const revalidate = 300;

// 动态参数路由必须提供 generateStaticParams 才会进入 ISR 缓存；新文章首次访问按需生成
export async function generateStaticParams() {
  const supabase = getSupabaseAdminClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("news_articles")
    .select("id")
    .eq("status", "published")
    .limit(500);
  return ((data ?? []) as { id: string }[]).map((row) => ({ id: row.id }));
}

export default async function NewsDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const article = await getArticleById(id);

  if (!article) {
    notFound();
  }

  const fallbackCover = `/covers/${article.categorySlug}.svg`;
  const hasBody = article.bodyContent.length > 0;
  const bodyText = article.bodyContent.join("\n");
  const summaryPrefix = article.summary.trim().slice(0, 60);
  const summaryIsDuplicate =
    hasBody && summaryPrefix.length > 0 && bodyText.includes(summaryPrefix);

  return (
    <NewsShell>
      <article className="mx-auto w-full max-w-6xl">
        <div className="mb-5 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-navy-900"
          >
            <ArrowLeft className="h-4 w-4" /> 返回新闻流
          </Link>
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Bookmark className="h-3.5 w-3.5" /> 收藏（待接入 Auth）
          </button>
        </div>

        <div className="nexus-card overflow-hidden">
          {/* 封面图：铺满整宽，图片失败时回退到分类封面 */}
          <div className="aspect-[21/9] w-full bg-navy-900 sm:aspect-[16/9]">
            <ArticleImage
              src={article.coverUrl}
              fallback={fallbackCover}
              alt={article.title}
              loading="eager"
            />
          </div>

          <div className="p-6 sm:p-10">
            {/* 元信息 */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded bg-brand-50 px-2.5 py-0.5 font-semibold text-brand-700">
                {article.categoryName}
              </span>
              {article.originType === "admin_manual" ? (
                <span className="rounded bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700">
                  站长站内发布
                </span>
              ) : (
                <span className="rounded bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-600">
                  原始 RSS / API 摘要
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-brand-600" />
                可信度 {article.credibilityScore}
              </span>
            </div>

            <h1 className="mt-4 text-2xl font-bold leading-snug tracking-tight text-navy-900 sm:text-4xl">
              {article.title}
            </h1>

            <div className="mt-4 flex flex-wrap items-center gap-4 border-b border-slate-100 pb-5 text-xs text-slate-500">
              <span>来源：{article.sourceName}</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                发布时间：{article.publishedAt.replace("T", " ").slice(0, 16)}
              </span>
            </div>

            {hasBody && !summaryIsDuplicate && (
              <div className="mt-6 rounded-xl border-l-4 border-brand-600 bg-surface-page p-4 text-sm leading-relaxed text-slate-700 sm:text-base">
                {article.summary}
              </div>
            )}

            {/* 正文铺满内容区：有完整正文展示正文，否则完整展示 RSS 原始摘要 */}
            {hasBody ? (
              <div className="mt-7 space-y-5 text-base leading-8 text-slate-800 sm:text-[17px] sm:leading-9">
                {article.bodyContent.map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
              </div>
            ) : (
              <>
                <div className="mt-7 space-y-5 text-base leading-8 text-slate-800 sm:text-[17px] sm:leading-9">
                  <p>{article.summary || "该来源未提供文字摘要，请点击下方按钮阅读原文。"}</p>
                </div>
                {article.originalUrl && (
                  <div className="mt-6 rounded-xl border border-brand-100 bg-brand-50/60 px-5 py-4 text-sm text-slate-700">
                    本条为公开 RSS 提供的原始摘要，完整正文请前往来源站点阅读。原文链接见下方。
                  </div>
                )}
              </>
            )}

            {/* 最底部原文链接 */}
            <div className="mt-10 rounded-xl border border-surface-border bg-surface-page p-5">
              {article.originalUrl ? (
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-navy-900">原文出处与核验</p>
                    <p className="mt-1 truncate text-xs text-slate-500">{article.originalUrl}</p>
                  </div>
                  <a
                    href={article.originalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="nexus-btn-primary shrink-0"
                  >
                    访问原文链接 <ExternalLink className="h-4 w-4" />
                  </a>
                </div>
              ) : (
                <p className="text-xs text-slate-600">
                  本文由 <strong>{article.sourceName}</strong> 在站内原创发布，无外部原文链接。
                </p>
              )}
            </div>
          </div>
        </div>
      </article>
    </NewsShell>
  );
}
