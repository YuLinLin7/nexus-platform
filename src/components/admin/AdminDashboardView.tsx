"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Database,
  FileCheck2,
  Files,
  FolderTree,
  Globe,
  Menu,
  Megaphone,
  Newspaper,
  PauseCircle,
  Pin,
  PlayCircle,
  Plus,
  Settings,
  ShieldAlert,
  Sliders,
  Upload,
  Users,
  X,
} from "lucide-react";
import { ADMIN_NAV_GROUPS, type AdminModuleId } from "@/config/navigation";
import { NEWS_CATEGORIES, UPLOAD_POLICY } from "@/config/site";
import {
  PREVIEW_ARTICLES,
  PREVIEW_FILES,
  PREVIEW_SERVICES,
  PREVIEW_SOURCES,
} from "@/data/prototype-preview";
import { DEFAULT_RANKING_WEIGHTS, computeCompositeScore } from "@/lib/ranking";
import type { NewsArticle } from "@/types/nexus";

const ICON_MAP: Record<AdminModuleId, React.ComponentType<{ className?: string }>> = {
  overview: BarChart3,
  news: Newspaper,
  sources: Globe,
  categories: FolderTree,
  weights: Sliders,
  ingestion: Activity,
  users: Users,
  files: Files,
  "file-review": FileCheck2,
  reports: ShieldAlert,
  announcements: Megaphone,
  settings: Settings,
  logs: ClipboardList,
};

export function AdminDashboardView() {
  const [activeModule, setActiveModule] = useState<AdminModuleId>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collectorPaused, setCollectorPaused] = useState(true);
  const [sources, setSources] = useState(PREVIEW_SOURCES);
  const [articles, setArticles] = useState<NewsArticle[]>(PREVIEW_ARTICLES);
  const [weights, setWeights] = useState(DEFAULT_RANKING_WEIGHTS);
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishForm, setPublishForm] = useState({
    title: "",
    categorySlug: "tech",
    summary: "",
    body: "",
    originalUrl: "",
    isPinned: false,
  });
  const [publishMessage, setPublishMessage] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    onConfirm: () => void;
  } | null>(null);

  const previewRankedScores = useMemo(() => {
    return articles.slice(0, 5).map((a, i) => ({
      id: a.id,
      title: a.title,
      categoryName: a.categoryName,
      score: computeCompositeScore(
        {
          categoryWeight: 1.15 - Math.min(i, 4) * 0.08,
          credibilityScore: a.credibilityScore,
          ageHours: 1.5 + i * 3,
          heatScore: a.heatScore,
          isPinned: a.isPinned,
          pinPriority: a.pinPriority || 10,
        },
        weights,
      ),
    }));
  }, [weights, articles]);

  const allAdminItems: { id: AdminModuleId; label: string }[] = ADMIN_NAV_GROUPS.flatMap((g) => [
    ...g.items,
  ]);
  const activeLabel = allAdminItems.find((i) => i.id === activeModule)?.label ?? "数据统计";

  function requestConfirm(title: string, description: string, onConfirm: () => void) {
    setConfirmState({ title, description, onConfirm });
  }

  function handlePublishSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!publishForm.title.trim() || !publishForm.summary.trim()) return;
    const cat = NEWS_CATEGORIES.find((c) => c.slug === publishForm.categorySlug) ?? NEWS_CATEGORIES[0];
    const next: NewsArticle = {
      id: `admin-draft-${Date.now()}`,
      title: `[预览草稿] ${publishForm.title.trim()}`,
      summary: publishForm.summary.trim(),
      bodyContent: publishForm.body
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
      summaryType: "source",
      originType: "admin_manual",
      categorySlug: cat.slug,
      categoryName: cat.name,
      sourceName: "NEXUS 站长发布",
      credibilityScore: 100,
      coverUrl: `/covers/${cat.slug}.svg`,
      originalUrl: publishForm.originalUrl.trim() || null,
      publishedAt: new Date().toISOString(),
      heatScore: 50,
      compositeScore: publishForm.isPinned ? 1100 : 80,
      isPinned: publishForm.isPinned,
      pinPriority: publishForm.isPinned ? 10 : 0,
      status: "published",
    };
    setArticles((prev) => [next, ...prev]);
    setPublishForm({ title: "", categorySlug: "tech", summary: "", body: "", originalUrl: "", isPinned: false });
    setPublishOpen(false);
    setPublishMessage("已添加到当前前端演示列表（尚未写入 Supabase，阶段 3 接入真实入库与审计日志）。");
  }

  return (
    <div className="flex min-h-screen bg-surface-page text-slate-900">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-navy-950/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* 左侧深蓝导航栏 */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-navy-900 text-slate-200 transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">
              N
            </span>
            <div>
              <p className="text-sm font-bold tracking-[0.14em] text-white">NEXUS</p>
              <p className="text-[10px] text-slate-400">站长管理后台</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="text-slate-400 hover:text-white lg:hidden"
            aria-label="关闭菜单"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="后台导航">
          {ADMIN_NAV_GROUPS.map((group) => (
            <div key={group.group} className="mb-5 last:mb-0">
              <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {group.group}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = ICON_MAP[item.id];
                  const active = activeModule === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveModule(item.id);
                        setPublishMessage(null);
                        setSidebarOpen(false);
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                        active
                          ? "bg-brand-600 font-medium text-white"
                          : "text-slate-300 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-white/10 p-4">
          <Link
            href="/"
            className="flex items-center justify-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> 返回新闻首页
          </Link>
        </div>
      </aside>

      {/* 右侧主内容区 */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-2 border-b border-surface-border bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-surface-border text-slate-600 lg:hidden"
              aria-label="打开侧边栏"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="truncate text-base font-semibold text-navy-900 sm:text-lg">
              {activeLabel}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <span className="hidden rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 md:inline-flex">
              UI 阶段 · 待接入服务端鉴权
            </span>
            <button
              type="button"
              onClick={() =>
                requestConfirm(
                  collectorPaused ? "恢复自动采集任务？" : "暂停自动采集任务？",
                  collectorPaused
                    ? "阶段 4 接入 Cloudflare Workers 后将按来源周期采集，并仅保留原始 RSS 摘要。"
                    : "暂停后将停止所有定时采集任务，直至管理员手动恢复。操作将写入系统审计日志。",
                  () => setCollectorPaused((v) => !v),
                )
              }
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                collectorPaused
                  ? "bg-brand-600 text-white hover:bg-brand-700"
                  : "border border-surface-border bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {collectorPaused ? (
                <>
                  <PlayCircle className="h-3.5 w-3.5" /> 采集已暂停
                </>
              ) : (
                <>
                  <PauseCircle className="h-3.5 w-3.5" /> 暂停采集
                </>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs leading-relaxed text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <p>
              <strong>权限与策略提示：</strong>当前为阶段 2 前端页面，统计指标保持 <code>—</code>，不伪造数据。文件上传<strong>目前仅开放管理员权限</strong>（管理员上限 <strong>500 MB</strong> / 默认用户上限 <strong>100 MB</strong>）；阶段 4 采集仅使用<strong>原始 RSS 摘要</strong>。
            </p>
          </div>

          {publishMessage && (
            <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
              {publishMessage}
            </div>
          )}

          {activeModule === "overview" && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  { label: "已发布新闻总数", value: "—", hint: "待接入 news_articles" },
                  { label: "启用中的 RSS/API 源", value: "—", hint: "阶段 4 仅用原始 RSS 摘要" },
                  { label: "管理员单文件上传上限", value: "500 MB", hint: "当前仅开放管理员上传" },
                  { label: "待处理私聊举报", value: "—", hint: "待接入 chat_reports" },
                ].map((card) => (
                  <div key={card.label} className="nexus-card p-5">
                    <p className="text-xs font-medium text-slate-500">{card.label}</p>
                    <p className="mt-2 text-2xl font-bold text-navy-900">{card.value}</p>
                    <p className="mt-1 text-[11px] text-slate-400">{card.hint}</p>
                  </div>
                ))}
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <section className="nexus-card p-6">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-navy-900">
                    <Database className="h-4 w-4 text-brand-600" /> 外部服务连接清单
                  </h2>
                  <div className="mt-4 divide-y divide-slate-100">
                    {PREVIEW_SERVICES.map((svc) => (
                      <div key={svc.key} className="flex items-center justify-between py-3">
                        <div>
                          <p className="text-sm font-medium text-slate-800">{svc.label}</p>
                          <p className="text-xs text-slate-500">{svc.note}</p>
                        </div>
                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700">
                          未配置
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="nexus-card p-6">
                  <h2 className="text-sm font-semibold text-navy-900">快捷管理入口</h2>
                  <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {(
                      [
                        { id: "news", label: "发布 / 置顶新闻" },
                        { id: "sources", label: "来源启停控制" },
                        { id: "weights", label: "权重实时调优" },
                        { id: "files", label: "管理员上传文件" },
                        { id: "file-review", label: "文件审核队列" },
                        { id: "reports", label: "私聊举报处置" },
                      ] as { id: AdminModuleId; label: string }[]
                    ).map((shortcut) => (
                      <button
                        key={shortcut.id}
                        type="button"
                        onClick={() => setActiveModule(shortcut.id)}
                        className="rounded-lg border border-surface-border bg-surface-page px-3 py-2.5 text-left text-xs font-medium text-slate-700 transition-colors hover:border-brand-500/40 hover:bg-brand-50 hover:text-brand-700"
                      >
                        {shortcut.label}
                      </button>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          )}

          {activeModule === "news" && (
            <div className="nexus-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border px-6 py-4">
                <div>
                  <h2 className="text-base font-semibold text-navy-900">新闻管理（发布站内新闻 / 人工置顶）</h2>
                  <p className="text-xs text-slate-500">管理员可直接发布图文新闻，也可管理采集稿件的置顶状态</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPublishOpen(true)}
                  className="nexus-btn-primary text-xs"
                >
                  <Plus className="h-4 w-4" /> 发布新闻
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {articles.map((article) => (
                  <div key={article.id} className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
                    <div className="flex min-w-0 flex-1 items-center gap-4">
                      <img
                        src={article.coverUrl}
                        alt={article.title}
                        className="hidden h-12 w-20 shrink-0 rounded-lg object-cover sm:block"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="rounded bg-brand-50 px-2 py-0.5 font-medium text-brand-700">
                            {article.categoryName}
                          </span>
                          {article.originType === "admin_manual" && (
                            <span className="rounded bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                              站长发布
                            </span>
                          )}
                          {article.isPinned && (
                            <span className="rounded bg-navy-900 px-2 py-0.5 text-white">已置顶</span>
                          )}
                          <span className="text-slate-400">{article.sourceName}</span>
                        </div>
                        <p className="mt-1 truncate text-sm font-medium text-slate-800">
                          {article.title}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        requestConfirm(
                          article.isPinned ? "取消置顶此新闻？" : "置顶此新闻到首页精选？",
                          "正式接入后端后，置顶变更会立即刷新排序并写入审计日志。",
                          () =>
                            setArticles((prev) =>
                              prev.map((a) =>
                                a.id === article.id ? { ...a, isPinned: !a.isPinned } : a,
                              ),
                            ),
                        )
                      }
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                        article.isPinned
                          ? "bg-navy-900 text-white"
                          : "border border-surface-border text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5" /> {article.isPinned ? "取消置顶" : "置顶"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeModule === "files" && (
            <div className="space-y-5">
              <div className="nexus-card p-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-navy-900">管理员文件上传与策略</h2>
                    <p className="mt-1 text-xs text-slate-500">
                      当前仅开放管理员上传（单文件上限 {UPLOAD_POLICY.adminMaxSizeBytes / (1024 * 1024)} MB）；普通用户上传暂未开放（预留上限 {UPLOAD_POLICY.userMaxSizeBytes / (1024 * 1024)} MB）。
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled
                    className="inline-flex cursor-not-allowed items-center gap-2 rounded-lg bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-500"
                  >
                    <Upload className="h-4 w-4" /> 上传文件（阶段 5 接入 R2）
                  </button>
                </div>
              </div>

              <div className="nexus-card divide-y divide-slate-100">
                {PREVIEW_FILES.map((file) => (
                  <div key={file.id} className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
                    <div>
                      <p className="text-sm font-medium text-slate-800">{file.title}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {file.fileName} · {file.version} · SHA-256: {file.sha256Prefix}
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                      {file.reviewStatus === "approved" ? "已审核（示例）" : "待审核（示例）"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeModule === "weights" && (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="nexus-card p-6 lg:col-span-5">
                <h2 className="text-base font-semibold text-navy-900">综合权重参数（无需改代码）</h2>
                <div className="mt-5 space-y-4">
                  {[
                    { key: "categoryWeight", label: "分类权重占比", min: 0, max: 1, step: 0.05 },
                    { key: "credibilityWeight", label: "来源可信度占比", min: 0, max: 1, step: 0.05 },
                    { key: "freshnessWeight", label: "发布时效占比", min: 0, max: 1, step: 0.05 },
                    { key: "heatWeight", label: "可验证热度占比", min: 0, max: 1, step: 0.05 },
                  ].map((slider) => {
                    const value = weights[slider.key as keyof typeof weights];
                    return (
                      <label key={slider.key} className="block">
                        <div className="flex justify-between text-xs font-medium text-slate-700">
                          <span>{slider.label}</span>
                          <span className="text-brand-600">{value.toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={slider.min}
                          max={slider.max}
                          step={slider.step}
                          value={value}
                          onChange={(e) =>
                            setWeights((prev) => ({
                              ...prev,
                              [slider.key]: Number(e.target.value),
                            }))
                          }
                          className="mt-1.5 w-full accent-brand-600"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="nexus-card p-6 lg:col-span-7">
                <h2 className="text-base font-semibold text-navy-900">实时排序得分预览</h2>
                <div className="mt-4 divide-y divide-slate-100">
                  {previewRankedScores
                    .sort((a, b) => b.score - a.score)
                    .map((item, idx) => (
                      <div key={item.id} className="flex items-center justify-between gap-4 py-3.5">
                        <div className="min-w-0">
                          <span className="mr-2 text-xs font-semibold text-slate-400">#{idx + 1}</span>
                          <span className="text-sm font-medium text-slate-800">{item.title}</span>
                          <p className="mt-0.5 text-xs text-slate-400">{item.categoryName}</p>
                        </div>
                        <span className="shrink-0 rounded-lg bg-navy-900 px-2.5 py-1 text-xs font-semibold text-white">
                          {item.score.toFixed(1)}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}

          {activeModule === "sources" && (
            <div className="nexus-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border px-6 py-4">
                <div>
                  <h2 className="text-base font-semibold text-navy-900">新闻来源管理</h2>
                  <p className="text-xs text-slate-500">阶段 4 采集仅使用原始 RSS 摘要，不调用外部 AI API</p>
                </div>
                <button type="button" className="nexus-btn-primary text-xs">
                  + 新增来源（阶段 4 接入）
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="bg-surface-page text-xs text-slate-500">
                    <tr>
                      <th className="px-6 py-3 font-medium">来源名称</th>
                      <th className="px-4 py-3 font-medium">协议</th>
                      <th className="px-4 py-3 font-medium">可信度</th>
                      <th className="px-4 py-3 font-medium">频率</th>
                      <th className="px-4 py-3 font-medium">状态</th>
                      <th className="px-6 py-3 text-right font-medium">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sources.map((src) => (
                      <tr key={src.id} className="hover:bg-slate-50">
                        <td className="px-6 py-3.5">
                          <p className="font-medium text-slate-800">{src.name}</p>
                          <p className="text-xs text-slate-400">{src.endpointUrl}</p>
                        </td>
                        <td className="px-4 py-3.5 text-xs uppercase text-slate-600">{src.sourceType}</td>
                        <td className="px-4 py-3.5 text-slate-700">{src.credibilityScore}</td>
                        <td className="px-4 py-3.5 text-slate-600">{src.fetchIntervalMinutes} 分钟</td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              src.isEnabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {src.isEnabled ? "已启用（预览）" : "已停用"}
                          </span>
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setSources((prev) =>
                                prev.map((s) =>
                                  s.id === src.id ? { ...s, isEnabled: !s.isEnabled } : s,
                                ),
                              )
                            }
                            className="text-xs font-medium text-brand-600 hover:text-brand-700"
                          >
                            {src.isEnabled ? "停用" : "启用"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeModule === "categories" && (
            <div className="nexus-card p-6">
              <h2 className="text-base font-semibold text-navy-900">新闻分类与优先级权重</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {NEWS_CATEGORIES.map((cat) => (
                  <div key={cat.id} className="rounded-xl border border-surface-border bg-surface-page p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-navy-900">{cat.name}</span>
                      <span className="rounded bg-white px-2 py-0.5 text-[11px] font-medium text-brand-600">
                        权重 {cat.weight.toFixed(2)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500">{cat.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {["ingestion", "users", "file-review", "reports", "announcements", "settings", "logs"].includes(
            activeModule,
          ) && (
            <div className="nexus-card p-8 text-center">
              <CheckCircle2 className="mx-auto h-9 w-9 text-brand-600" />
              <h2 className="mt-3 text-base font-semibold text-navy-900">{activeLabel}</h2>
              <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-500">
                {activeModule === "ingestion"
                  ? "阶段 4 采集模式已锁定为：仅使用原始 RSS 摘要（不调用 AI 摘要 API）。"
                  : "对应数据表与 RLS 策略已在迁移脚本中就绪，待阶段 3~7 接入真实服务端接口。"}
              </p>
            </div>
          )}
        </main>
      </div>

      {/* 管理员发布新闻弹窗 */}
      {publishOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="publish-news-title"
        >
          <form
            onSubmit={handlePublishSubmit}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-elevated"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 id="publish-news-title" className="text-base font-semibold text-navy-900">
                发布站内新闻（管理员）
              </h3>
              <button type="button" onClick={() => setPublishOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm">
              <label className="block">
                <span className="text-xs font-medium text-slate-700">新闻标题 *</span>
                <input
                  required
                  type="text"
                  value={publishForm.title}
                  onChange={(e) => setPublishForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="请输入新闻标题"
                  className="mt-1 w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-medium text-slate-700">新闻分类</span>
                  <select
                    value={publishForm.categorySlug}
                    onChange={(e) => setPublishForm((p) => ({ ...p, categorySlug: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-surface-border bg-white px-3 py-2 text-sm"
                  >
                    {NEWS_CATEGORIES.map((c) => (
                      <option key={c.slug} value={c.slug}>{c.name}</option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-700">原文链接（选填）</span>
                  <input
                    type="url"
                    value={publishForm.originalUrl}
                    onChange={(e) => setPublishForm((p) => ({ ...p, originalUrl: e.target.value }))}
                    placeholder="https://..."
                    className="mt-1 w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-medium text-slate-700">新闻简介 *</span>
                <textarea
                  required
                  rows={2}
                  value={publishForm.summary}
                  onChange={(e) => setPublishForm((p) => ({ ...p, summary: e.target.value }))}
                  placeholder="用于首页卡片展示的简短摘要"
                  className="mt-1 w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700">站内阅读正文</span>
                <textarea
                  rows={5}
                  value={publishForm.body}
                  onChange={(e) => setPublishForm((p) => ({ ...p, body: e.target.value }))}
                  placeholder="按段落换行输入站内阅读正文..."
                  className="mt-1 w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                />
              </label>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={publishForm.isPinned}
                  onChange={(e) => setPublishForm((p) => ({ ...p, isPinned: e.target.checked }))}
                  className="rounded accent-brand-600"
                />
                发布后置顶至首页头条
              </label>
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <button type="button" onClick={() => setPublishOpen(false)} className="nexus-btn-secondary">
                取消
              </button>
              <button type="submit" className="nexus-btn-primary">
                发布到演示列表
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 高危操作二次确认弹窗 */}
      {confirmState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-confirm-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-elevated">
            <h3 id="admin-confirm-title" className="text-base font-semibold text-navy-900">
              {confirmState.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {confirmState.description}
            </p>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmState(null)}
                className="nexus-btn-secondary"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  confirmState.onConfirm();
                  setConfirmState(null);
                }}
                className="nexus-btn-primary"
              >
                确认执行
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
