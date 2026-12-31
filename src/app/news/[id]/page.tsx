import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Bookmark, Clock, ExternalLink, ShieldCheck } from "lucide-react";
import { PREVIEW_ARTICLES } from "@/data/prototype-preview";
import { NewsShell } from "@/components/layout/NewsShell";

export function generateStaticParams() {
  return PREVIEW_ARTICLES.map((article) => ({ id: article.id }));
}

export default async function NewsDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const article = PREVIEW_ARTICLES.find((item) => item.id === id);

  if (!article) {
    notFound();
  }

  return (
    <NewsShell>
      <article className="mx-auto max-w-3xl">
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
          {/* 封面图 */}
          <div className="aspect-[16/9] w-full bg-navy-900">
            <img
              src={article.coverUrl}
              alt={article.title}
              className="h-full w-full object-cover"
            />
          </div>

          <div className="p-6 sm:p-9">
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
                <span className="rounded bg-slate-100 px-2.5 py-0.5 text-slate-600">
                  原始 RSS / API 摘要
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-brand-600" />
                可信度 {article.credibilityScore}
              </span>
            </div>

            <h1 className="mt-4 text-2xl font-bold leading-snug tracking-tight text-navy-900 sm:text-3xl">
              {article.title}
            </h1>

            <div className="mt-4 flex flex-wrap items-center gap-4 border-b border-slate-100 pb-5 text-xs text-slate-500">
              <span>来源：{article.sourceName}</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                发布时间：{article.publishedAt.replace("T", " ").slice(0, 16)}
              </span>
            </div>

            {/* 导语 / 原始摘要 */}
            <div className="mt-6 rounded-xl border-l-4 border-brand-600 bg-surface-page p-4 text-sm leading-relaxed text-slate-700">
              {article.summary}
            </div>

            {/* 站内阅读正文 */}
            <div className="mt-6 space-y-4 text-[15.5px] leading-8 text-slate-800">
              {article.bodyContent.map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            </div>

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
