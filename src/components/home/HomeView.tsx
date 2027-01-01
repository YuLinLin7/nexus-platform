"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Clock, Flame, LayoutGrid, List, Pin, Search, Sparkles } from "lucide-react";
import { NEWS_CATEGORIES } from "@/config/site";
import { NewsShell } from "@/components/layout/NewsShell";
import { ArticleImage } from "@/components/news/ArticleImage";
import type { NewsArticle } from "@/types/nexus";

const PAGE_SIZE = 6;
const LAYOUT_STORAGE_KEY = "nexus_news_layout";

function formatClock(iso: string) {
  return iso.slice(11, 16);
}

export function HomeView({ articles = [] }: { articles?: NewsArticle[] }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [sortMode, setSortMode] = useState<"composite" | "latest" | "hot">("composite");
  const [layoutMode, setLayoutMode] = useState<"grid" | "list">("grid");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const pathname = usePathname();
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  // 读取用户上次选择的版面排列方式（并排网格 / 单行列表）
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
      if (saved === "grid" || saved === "list") {
        setLayoutMode(saved);
      }
    } catch {
      // 忽略无痕模式下 localStorage 限制
    }
  }, []);

  function changeLayout(mode: "grid" | "list") {
    setLayoutMode(mode);
    try {
      window.localStorage.setItem(LAYOUT_STORAGE_KEY, mode);
    } catch {
      // 忽略
    }
  }

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = articles.filter((item) => {
      const matchCat = selectedCategory === "all" || item.categorySlug === selectedCategory;
      const matchQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.sourceName.toLowerCase().includes(q);
      return matchCat && matchQuery;
    });

    return [...list].sort((a, b) => {
      if (sortMode === "latest") return b.publishedAt.localeCompare(a.publishedAt);
      if (sortMode === "hot") return b.heatScore - a.heatScore;
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return b.compositeScore - a.compositeScore;
    });
  }, [articles, searchQuery, selectedCategory, sortMode]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [searchQuery, selectedCategory, sortMode]);

  useEffect(() => {
    const target = sentinelRef.current;
    if (!target || visibleCount >= filteredArticles.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + 4, filteredArticles.length));
        }
      },
      { rootMargin: "160px" },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [visibleCount, filteredArticles.length]);

  const leadArticle = filteredArticles[0];
  const feedArticles = filteredArticles.slice(1, visibleCount);
  const hasMore = visibleCount < filteredArticles.length;

  return (
    <NewsShell searchQuery={searchQuery} onSearchChange={setSearchQuery}>
      {/* 点击新闻后立即出现的顶部进度条，消除等待无反馈感 */}
      {pendingHref && (
        <div
          className="fixed inset-x-0 top-0 z-[60] h-1 overflow-hidden bg-brand-100"
          role="progressbar"
          aria-label="正在加载页面"
        >
          <div className="nexus-nav-progress h-full w-1/3 bg-brand-600" />
        </div>
      )}

      {/* 移动端搜索框 */}
      <label className="relative mb-4 block sm:hidden">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="搜索新闻标题、简介或来源..."
          className="w-full rounded-lg border border-surface-border bg-white py-2 pl-9 pr-4 text-sm text-slate-800"
        />
      </label>

      {/* 顶部标题、排序与版面排列切换控制 */}
      <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-navy-900 sm:text-2xl">
            {selectedCategory === "all"
              ? "今日资讯"
              : NEWS_CATEGORIES.find((c) => c.slug === selectedCategory)?.name ?? "新闻列表"}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            点击任意新闻在站内浏览全文，底部附原文链接 · 向下滚动自动加载更多
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* 排序切换 */}
          <div className="inline-flex rounded-lg border border-surface-border bg-white p-1">
            {[
              { key: "composite", label: "综合推荐" },
              { key: "latest", label: "最新" },
              { key: "hot", label: "热门" },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSortMode(tab.key as "composite" | "latest" | "hot")}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  sortMode === tab.key
                    ? "bg-navy-900 text-white"
                    : "text-slate-600 hover:text-navy-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* 版面排列切换按钮：并排卡片 / 一行一个 */}
          <div
            className="inline-flex rounded-lg border border-surface-border bg-white p-1"
            role="group"
            aria-label="新闻排列方式"
          >
            <button
              type="button"
              onClick={() => changeLayout("grid")}
              aria-pressed={layoutMode === "grid"}
              title="多栏并排卡片视图"
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                layoutMode === "grid"
                  ? "bg-brand-600 text-white"
                  : "text-slate-600 hover:text-navy-900"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>并排</span>
            </button>
            <button
              type="button"
              onClick={() => changeLayout("list")}
              aria-pressed={layoutMode === "list"}
              title="一行一个列表视图"
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                layoutMode === "list"
                  ? "bg-brand-600 text-white"
                  : "text-slate-600 hover:text-navy-900"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>列表</span>
            </button>
          </div>
        </div>
      </div>

      {/* 分类筛选标签条（放在主新闻区顶部，不再占用左侧边栏） */}
      <div className="no-scrollbar mb-5 flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSelectedCategory("all")}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
            selectedCategory === "all"
              ? "bg-brand-600 text-white"
              : "border border-surface-border bg-white text-slate-600 hover:border-brand-500/40"
          }`}
        >
          全部分类
        </button>
        {NEWS_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setSelectedCategory(cat.slug)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              selectedCategory === cat.slug
                ? "bg-brand-600 text-white"
                : "border border-surface-border bg-white text-slate-600 hover:border-brand-500/40"
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* 头条新闻大卡片 */}
      {leadArticle ? (
        <Link
          href={`/news/${leadArticle.id}`}
          onClick={() => setPendingHref(`/news/${leadArticle.id}`)}
          aria-busy={pendingHref === `/news/${leadArticle.id}`}
          className="nexus-card-hover group mb-6 grid overflow-hidden md:grid-cols-12"
        >
          <div className="relative aspect-[16/9] overflow-hidden bg-navy-900 md:col-span-6 md:aspect-auto md:min-h-[260px]">
            <ArticleImage
              src={leadArticle.coverUrl}
              fallback={`/covers/${leadArticle.categorySlug}.svg`}
              alt={leadArticle.title}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          </div>
          <div className="flex flex-col justify-between p-6 md:col-span-6">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-600 px-2.5 py-0.5 font-semibold text-white">
                  {leadArticle.isPinned ? (
                    <>
                      <Pin className="h-3 w-3" /> 置顶精选
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3 w-3" /> 头条
                    </>
                  )}
                </span>
                <span className="rounded bg-brand-50 px-2 py-0.5 font-medium text-brand-700">
                  {leadArticle.categoryName}
                </span>
                {leadArticle.originType === "admin_manual" && (
                  <span className="rounded bg-navy-900 px-2 py-0.5 text-white">站长发布</span>
                )}
              </div>

              <h2 className="mt-3 text-xl font-bold leading-snug text-navy-900 transition-colors group-hover:text-brand-600 sm:text-2xl">
                {leadArticle.title}
              </h2>
              <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-slate-600">
                {leadArticle.summary}
              </p>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs text-slate-500">
              <span>{leadArticle.sourceName}</span>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <Flame className="h-3.5 w-3.5 text-brand-600" /> {leadArticle.heatScore}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" /> {formatClock(leadArticle.publishedAt)}
                </span>
              </div>
            </div>
          </div>
        </Link>
      ) : (
        <div className="nexus-card p-10 text-center text-sm text-slate-500">
          当前筛选条件下暂无新闻条目，请更换关键词或分类。
        </div>
      )}

      {/* 新闻信息流：支持「并排卡片网格」与「一行一个列表」自由切换 */}
      {layoutMode === "grid" ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-2 xl:grid-cols-3" data-layout-mode="grid">
          {feedArticles.map((article) => {
            const href = `/news/${article.id}`;
            return (
              <Link
                key={article.id}
                href={href}
                onClick={() => setPendingHref(href)}
                aria-busy={pendingHref === href}
                className="nexus-card-hover group flex flex-col overflow-hidden"
              >
                <div className="relative aspect-[16/10] overflow-hidden bg-navy-900 sm:aspect-[16/9]">
                  <ArticleImage
                    src={article.coverUrl}
                    fallback={`/covers/${article.categorySlug}.svg`}
                    alt={article.title}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>

                <div className="flex flex-1 flex-col p-3 sm:p-5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] sm:gap-2 sm:text-[11px]">
                    <span className="rounded bg-brand-50 px-1.5 py-0.5 font-medium text-brand-700 sm:px-2">
                      {article.categoryName}
                    </span>
                    {article.isPinned && (
                      <span className="rounded bg-navy-900 px-1.5 py-0.5 text-white sm:px-2">置顶</span>
                    )}
                    {article.originType === "admin_manual" && (
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700 sm:px-2">
                        站长发布
                      </span>
                    )}
                    <span className="ml-auto hidden text-slate-400 sm:inline">
                      可信度 {article.credibilityScore}
                    </span>
                  </div>

                  <h3 className="mt-2 line-clamp-2 text-sm font-semibold leading-snug text-navy-900 transition-colors group-hover:text-brand-600 sm:mt-2.5 sm:text-base">
                    {article.title}
                  </h3>
                  <p className="mt-1.5 line-clamp-1 flex-1 text-xs leading-relaxed text-slate-600 sm:mt-2 sm:line-clamp-2 sm:text-sm">
                    {article.summary}
                  </p>

                  <div className="mt-3 flex items-center justify-between gap-1 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 sm:mt-4 sm:pt-3 sm:text-xs">
                    <span className="truncate">{article.sourceName}</span>
                    <span className="shrink-0 font-medium text-brand-600">站内阅读 →</span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4" data-layout-mode="list">
          {feedArticles.map((article) => {
            const href = `/news/${article.id}`;
            return (
            <Link
              key={article.id}
              href={href}
              onClick={() => setPendingHref(href)}
              aria-busy={pendingHref === href}
              className="nexus-card-hover group grid overflow-hidden sm:grid-cols-12"
            >
              <div className="relative aspect-[16/9] overflow-hidden bg-navy-900 sm:col-span-4 sm:aspect-[16/10] sm:h-full">
                <ArticleImage
                  src={article.coverUrl}
                  fallback={`/covers/${article.categorySlug}.svg`}
                  alt={article.title}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </div>

              <div className="flex flex-col justify-between p-5 sm:col-span-8">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="rounded bg-brand-50 px-2 py-0.5 font-medium text-brand-700">
                      {article.categoryName}
                    </span>
                    {article.isPinned && (
                      <span className="rounded bg-navy-900 px-2 py-0.5 text-white">置顶</span>
                    )}
                    {article.originType === "admin_manual" && (
                      <span className="rounded bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                        站长发布
                      </span>
                    )}
                    <span className="text-slate-400">可信度 {article.credibilityScore}</span>
                  </div>

                  <h3 className="mt-2.5 line-clamp-2 text-lg font-semibold leading-snug text-navy-900 transition-colors group-hover:text-brand-600">
                    {article.title}
                  </h3>
                  <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600">
                    {article.summary}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <span>{article.sourceName}</span>
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Flame className="h-3.5 w-3.5 text-slate-400" /> 热度 {article.heatScore}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-slate-400" /> {formatClock(article.publishedAt)}
                    </span>
                    <span className="font-medium text-brand-600">站内阅读 →</span>
                  </div>
                </div>
              </div>
            </Link>
            );
          })}
        </div>
      )}

      {/* 无限滚动哨兵与手动加载兜底 */}
      <div ref={sentinelRef} className="mt-8 flex flex-col items-center gap-2 py-4">
        {hasMore ? (
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => Math.min(prev + 4, filteredArticles.length))}
            className="nexus-btn-secondary"
          >
            向下滚动或点击加载更多新闻（剩余 {filteredArticles.length - visibleCount} 条）
          </button>
        ) : (
          <p className="text-xs text-slate-400">
            已显示全部 {filteredArticles.length} 条当前新闻
          </p>
        )}
      </div>
    </NewsShell>
  );
}
