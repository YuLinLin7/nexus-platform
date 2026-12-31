"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  ClipboardList,
  Database,
  FileCheck2,
  Files,
  FolderTree,
  Globe,
  Megaphone,
  Menu,
  Newspaper,
  PauseCircle,
  Pin,
  PlayCircle,
  Plus,
  Settings,
  ShieldAlert,
  Sliders,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { runAdminAction, type AdminActionPayload } from "@/app/actions/admin";
import type { AdminSnapshot, AdminIdentity } from "@/lib/admin/types";
import { getSettingValue } from "@/lib/admin/types";
import { DEFAULT_RANKING_WEIGHTS, computeCompositeScore } from "@/lib/ranking";
import { ADMIN_NAV_GROUPS, type AdminModuleId } from "@/config/navigation";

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

const INPUT_CLASS =
  "mt-1 w-full rounded-lg border border-surface-border bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20";
const ROW_BTN =
  "rounded-lg border border-surface-border px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50";
const DANGER_BTN =
  "rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50";

function fmtDate(iso: string | null | undefined) {
  if (!iso) return "—";
  return iso.replace("T", " ").slice(0, 16);
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-elevated">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-base font-semibold text-navy-900">{title}</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700">
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function AdminDashboardView({
  snapshot,
  admin,
}: {
  snapshot: AdminSnapshot;
  admin: AdminIdentity;
}) {
  const router = useRouter();
  const [activeModule, setActiveModule] = useState<AdminModuleId>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const [dialog, setDialog] = useState<{
    title: string;
    description: string;
    onConfirm: () => void;
  } | null>(null);
  const [modal, setModal] = useState<"news" | "source" | "category" | "announcement" | null>(null);
  const [userFilter, setUserFilter] = useState("");

  const [newsForm, setNewsForm] = useState({
    title: "",
    summary: "",
    body: "",
    categoryId: snapshot.categories[0]?.id ?? "",
    originalUrl: "",
    isPinned: false,
    status: "published" as "draft" | "published",
  });
  const [sourceForm, setSourceForm] = useState({
    name: "",
    sourceType: "rss" as "rss" | "atom" | "api",
    endpointUrl: "",
    defaultCategoryId: "",
    credibilityScore: 70,
    fetchIntervalMinutes: 30,
    isEnabled: false,
  });
  const [categoryForm, setCategoryForm] = useState({
    slug: "",
    name: "",
    description: "",
    weight: 1,
    sortOrder: 100,
    isEnabled: true,
  });
  const [announcementForm, setAnnouncementForm] = useState({
    title: "",
    content: "",
    level: "info" as "info" | "warning" | "maintenance",
    isActive: false,
    endsAt: "",
  });
  const [weightDraft, setWeightDraft] = useState(() =>
    getSettingValue(snapshot.settings, "ranking_weights", DEFAULT_RANKING_WEIGHTS),
  );
  const [ingestionDraft, setIngestionDraft] = useState(() =>
    getSettingValue(snapshot.settings, "ingestion_control", {
      globalPaused: true,
      defaultIntervalMinutes: 30,
      maxRetries: 3,
      summaryMode: "rss_only",
    }),
  );
  const [identityDraft, setIdentityDraft] = useState(() =>
    getSettingValue(snapshot.settings, "site_identity", {
      name: "NEXUS",
      tagline: "个人新闻资讯与数字资源共享平台",
      maintenanceMode: false,
    }),
  );
  const [uploadPolicyDraft, setUploadPolicyDraft] = useState(() =>
    getSettingValue(snapshot.settings, "upload_policy", {
      adminOnlyUpload: true,
      userMaxSizeBytes: 104857600,
      adminMaxSizeBytes: 524288000,
      requireManualReview: true,
    }),
  );
  const [reviewNoteById, setReviewNoteById] = useState<Record<string, string>>({});
  const [reportNoteById, setReportNoteById] = useState<Record<string, string>>({});
  const [userDraftById, setUserDraftById] = useState<
    Record<string, { role: string; status: string }>
  >({});

  const allAdminItems: { id: AdminModuleId; label: string }[] = ADMIN_NAV_GROUPS.flatMap((g) => [
    ...g.items,
  ]);
  const activeLabel = allAdminItems.find((i) => i.id === activeModule)?.label ?? "数据统计";
  const categoryMap = useMemo(
    () => new Map(snapshot.categories.map((c) => [c.id, c])),
    [snapshot.categories],
  );
  const profileMap = useMemo(
    () => new Map(snapshot.profiles.map((p) => [p.id, p])),
    [snapshot.profiles],
  );

  function invoke(payload: AdminActionPayload, onSuccess?: () => void) {
    setBanner(null);
    startTransition(async () => {
      const result = await runAdminAction(payload);
      if (result.ok) {
        setBanner({ ok: true, text: result.message ?? "操作成功。" });
        onSuccess?.();
        router.refresh();
      } else {
        setBanner({ ok: false, text: result.error ?? "操作失败。" });
      }
    });
  }

  function confirmThen(title: string, description: string, action: () => void) {
    setDialog({ title, description, onConfirm: action });
  }

  function openModal(name: "news" | "source" | "category" | "announcement") {
    setBanner(null);
    if (name === "news") {
      setNewsForm((f) => ({ ...f, categoryId: snapshot.categories[0]?.id ?? "" }));
    }
    if (name === "source") {
      setSourceForm((f) => ({ ...f, defaultCategoryId: snapshot.categories[0]?.id ?? "" }));
    }
    setModal(name);
  }

  const rankedPreview = useMemo(() => {
    return snapshot.articles.slice(0, 5).map((a) => ({
      id: a.id,
      title: a.title,
      categoryName: categoryMap.get(a.category_id)?.name ?? "未分类",
      score: computeCompositeScore(
        {
          categoryWeight: Number(categoryMap.get(a.category_id)?.weight ?? 1),
          credibilityScore: a.origin_type === "admin_manual" ? 100 : 70,
          ageHours: Math.max(0, (Date.now() - new Date(a.published_at).getTime()) / 3600000),
          heatScore: Number(a.heat_score ?? 0),
          isPinned: a.is_pinned,
          pinPriority: a.pin_priority,
        },
        weightDraft,
      ),
    }));
  }, [snapshot.articles, categoryMap, weightDraft]);

  const filteredProfiles = useMemo(() => {
    const q = userFilter.trim().toLowerCase();
    if (!q) return snapshot.profiles;
    return snapshot.profiles.filter(
      (p) =>
        p.email?.toLowerCase().includes(q) ||
        p.username.toLowerCase().includes(q) ||
        p.user_uid.includes(q),
    );
  }, [snapshot.profiles, userFilter]);

  return (
    <div className="flex min-h-screen bg-surface-page text-slate-900">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-navy-950/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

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
                        setBanner(null);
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
            <span className="hidden rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 md:inline-flex">
              已连接 Supabase · {admin.role}
            </span>
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                confirmThen(
                  ingestionDraft.globalPaused ? "恢复自动采集全局开关？" : "暂停自动采集全局开关？",
                  "操作将写入 site_settings.ingestion_control 并记录审计日志；实际采集任务在阶段 4 接入。",
                  () =>
                    invoke({
                      op: "setting.save",
                      key: "ingestion_control",
                      value: { ...ingestionDraft, globalPaused: !ingestionDraft.globalPaused },
                    }),
                )
              }
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                ingestionDraft.globalPaused
                  ? "bg-brand-600 text-white hover:bg-brand-700"
                  : "border border-surface-border bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {ingestionDraft.globalPaused ? (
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
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-brand-100 bg-brand-50/70 p-4 text-xs leading-relaxed text-navy-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
            <p>
              <strong>权限与策略：</strong>所有操作均在服务端二次校验管理员身份、受 PostgreSQL RLS
              约束并写入 <code>audit_logs</code>。当前仅开放管理员上传（上限 500 MB）；真实文件直传在阶段 5
              接入 R2；采集仅使用原始 RSS 摘要。
            </p>
          </div>

          {banner && (
            <div
              className={`mb-5 rounded-xl border px-4 py-3 text-xs ${
                banner.ok
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              {banner.text}
            </div>
          )}

          {activeModule === "overview" && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  { label: "已发布新闻总数", value: snapshot.stats.publishedArticles, hint: "news_articles（真实数据）" },
                  { label: "启用中的 RSS/API 源", value: snapshot.stats.enabledSources, hint: "阶段 4 仅用原始 RSS 摘要" },
                  { label: "注册用户总数", value: snapshot.stats.totalUsers, hint: "profiles（真实数据）" },
                  { label: "待处理私聊举报", value: snapshot.stats.pendingReports, hint: "chat_reports" },
                  { label: "待审核文件", value: snapshot.stats.pendingFiles, hint: "resource_files" },
                  { label: "已审核文件", value: snapshot.stats.totalFiles - snapshot.stats.pendingFiles, hint: "resource_files" },
                  { label: "累计下载次数", value: snapshot.stats.totalDownloads, hint: "resource_files.download_count" },
                  { label: "审计日志（近 100 条）", value: snapshot.stats.auditCount, hint: "audit_logs" },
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
                    {snapshot.serviceStatus.map((svc) => (
                      <div key={svc.key} className="flex items-center justify-between py-3">
                        <div>
                          <p className="text-sm font-medium text-slate-800">{svc.label}</p>
                          <p className="text-xs text-slate-500">{svc.note}</p>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            svc.configured
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {svc.configured ? "已配置" : "未配置"}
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
                        { id: "file-review", label: "文件审核队列" },
                        { id: "reports", label: "私聊举报处置" },
                        { id: "logs", label: "审计日志" },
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
                  <h2 className="text-base font-semibold text-navy-900">新闻管理（真实入库）</h2>
                  <p className="text-xs text-slate-500">发布后即时出现在首页新闻流与站内详情页</p>
                </div>
                <button type="button" onClick={() => openModal("news")} className="nexus-btn-primary text-xs">
                  <Plus className="h-4 w-4" /> 发布新闻
                </button>
              </div>
              {snapshot.articles.length === 0 ? (
                <p className="px-6 py-10 text-center text-sm text-slate-500">暂无新闻，点击右上角发布第一条。</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {snapshot.articles.map((article) => (
                    <div key={article.id} className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
                      <div className="flex min-w-0 flex-1 items-center gap-4">
                        <img
                          src={article.cover_url || `/covers/${categoryMap.get(article.category_id)?.slug ?? "other"}.svg`}
                          alt={article.title}
                          className="hidden h-12 w-20 shrink-0 rounded-lg object-cover sm:block"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="rounded bg-brand-50 px-2 py-0.5 font-medium text-brand-700">
                              {categoryMap.get(article.category_id)?.name ?? "未分类"}
                            </span>
                            {article.origin_type === "admin_manual" && (
                              <span className="rounded bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                                站长发布
                              </span>
                            )}
                            <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-600">
                              {article.status}
                            </span>
                            {article.is_pinned && (
                              <span className="rounded bg-navy-900 px-2 py-0.5 text-white">已置顶</span>
                            )}
                            <span className="text-slate-400">{fmtDate(article.published_at)}</span>
                          </div>
                          <p className="mt-1 truncate text-sm font-medium text-slate-800">{article.title}</p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            confirmThen(
                              article.is_pinned ? "取消置顶此新闻？" : "置顶此新闻到首页精选？",
                              "变更会立即写入数据库并刷新首页排序。",
                              () => invoke({ op: "article.update", id: article.id, isPinned: !article.is_pinned }),
                            )
                          }
                          className={article.is_pinned ? "nexus-btn-primary text-xs" : ROW_BTN}
                        >
                          <Pin className="mr-1 inline h-3.5 w-3.5" />
                          {article.is_pinned ? "取消置顶" : "置顶"}
                        </button>
                        <select
                          aria-label="新闻状态"
                          value={article.status}
                          onChange={(e) =>
                            invoke({
                              op: "article.update",
                              id: article.id,
                              status: e.target.value as "draft" | "published" | "hidden",
                            })
                          }
                          className="rounded-lg border border-surface-border bg-white px-2 py-1.5 text-xs"
                        >
                          <option value="published">已发布</option>
                          <option value="draft">草稿</option>
                          <option value="hidden">隐藏</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            confirmThen("删除此新闻？", `《${article.title}》将被永久删除，操作写入审计日志。`, () =>
                              invoke({ op: "article.delete", id: article.id }),
                            )
                          }
                          className={DANGER_BTN}
                          aria-label="删除新闻"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeModule === "sources" && (
            <div className="nexus-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border px-6 py-4">
                <div>
                  <h2 className="text-base font-semibold text-navy-900">新闻来源管理</h2>
                  <p className="text-xs text-slate-500">阶段 4 采集仅使用原始 RSS 摘要，不调用外部 AI API</p>
                </div>
                <button type="button" onClick={() => openModal("source")} className="nexus-btn-primary text-xs">
                  <Plus className="h-4 w-4" /> 新增来源
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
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
                    {snapshot.sources.map((src) => (
                      <tr key={src.id} className="hover:bg-slate-50">
                        <td className="px-6 py-3.5">
                          <p className="font-medium text-slate-800">{src.name}</p>
                          <p className="max-w-xs truncate text-xs text-slate-400">{src.endpoint_url}</p>
                        </td>
                        <td className="px-4 py-3.5 text-xs uppercase text-slate-600">{src.source_type}</td>
                        <td className="px-4 py-3.5 text-slate-700">{Number(src.credibility_score)}</td>
                        <td className="px-4 py-3.5 text-slate-600">{src.fetch_interval_minutes} 分钟</td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              src.is_enabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {src.is_enabled ? "已启用" : "已停用"}
                          </span>
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                confirmThen(
                                  src.is_enabled ? `停用「${src.name}」？` : `启用「${src.name}」？`,
                                  "状态将写入 news_sources 并记录审计日志。",
                                  () => invoke({ op: "source.update", id: src.id, isEnabled: !src.is_enabled }),
                                )
                              }
                              className="text-xs font-medium text-brand-600 hover:text-brand-700"
                            >
                              {src.is_enabled ? "停用" : "启用"}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                confirmThen("删除此来源？", `来源「${src.name}」及其采集任务记录将被删除。`, () =>
                                  invoke({ op: "source.delete", id: src.id }),
                                )
                              }
                              className={DANGER_BTN}
                              aria-label="删除来源"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {snapshot.sources.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-6 py-10 text-center text-sm text-slate-500">
                          暂无新闻来源，点击右上角新增。
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeModule === "categories" && (
            <div className="space-y-5">
              <div className="flex justify-end">
                <button type="button" onClick={() => openModal("category")} className="nexus-btn-primary text-xs">
                  <Plus className="h-4 w-4" /> 新增分类
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {snapshot.categories.map((cat) => (
                  <div key={cat.id} className="nexus-card p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-navy-900">{cat.name}</span>
                      <span className="rounded bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-700">
                        权重 {Number(cat.weight).toFixed(2)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500">{cat.description || "—"}</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      slug: {cat.slug} · 排序 {cat.sort_order}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        onClick={() =>
                          invoke({ op: "category.update", id: cat.id, isEnabled: !cat.is_enabled })
                        }
                        className={ROW_BTN}
                      >
                        {cat.is_enabled ? "停用" : "启用"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          confirmThen("删除此分类？", `分类「${cat.name}」下若仍有关联新闻将无法删除。`, () =>
                            invoke({ op: "category.delete", id: cat.id }),
                          )
                        }
                        className={DANGER_BTN}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeModule === "weights" && (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="nexus-card p-6 lg:col-span-5">
                <h2 className="text-base font-semibold text-navy-900">综合权重参数（存入 site_settings）</h2>
                <div className="mt-5 space-y-4">
                  {[
                    { key: "categoryWeight", label: "分类权重占比", min: 0, max: 1, step: 0.05 },
                    { key: "credibilityWeight", label: "来源可信度占比", min: 0, max: 1, step: 0.05 },
                    { key: "freshnessWeight", label: "发布时效占比", min: 0, max: 1, step: 0.05 },
                    { key: "heatWeight", label: "可验证热度占比", min: 0, max: 1, step: 0.05 },
                  ].map((slider) => {
                    const value = weightDraft[slider.key as keyof typeof weightDraft] as number;
                    return (
                      <label key={slider.key} className="block">
                        <div className="flex justify-between text-xs font-medium text-slate-700">
                          <span>{slider.label}</span>
                          <span className="text-brand-600">{Number(value).toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={slider.min}
                          max={slider.max}
                          step={slider.step}
                          value={Number(value)}
                          onChange={(e) =>
                            setWeightDraft((prev) => ({ ...prev, [slider.key]: Number(e.target.value) }))
                          }
                          className="mt-1.5 w-full accent-brand-600"
                        />
                      </label>
                    );
                  })}
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700">时效半衰期（小时）</span>
                    <input
                      type="number"
                      min={1}
                      max={720}
                      value={weightDraft.halfLifeHours}
                      onChange={(e) =>
                        setWeightDraft((prev) => ({ ...prev, halfLifeHours: Number(e.target.value) }))
                      }
                      className={INPUT_CLASS}
                    />
                  </label>
                </div>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    invoke({ op: "setting.save", key: "ranking_weights", value: { ...weightDraft } })
                  }
                  className="nexus-btn-primary mt-5 w-full text-xs"
                >
                  保存权重配置
                </button>
              </div>

              <div className="nexus-card p-6 lg:col-span-7">
                <h2 className="text-base font-semibold text-navy-900">实时排序得分预览（基于真实新闻）</h2>
                <div className="mt-4 divide-y divide-slate-100">
                  {rankedPreview.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500">暂无新闻可用于排序预览。</p>
                  ) : (
                    [...rankedPreview]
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
                      ))
                  )}
                </div>
              </div>
            </div>
          )}

          {activeModule === "ingestion" && (
            <div className="space-y-6">
              <div className="nexus-card p-6">
                <h2 className="text-base font-semibold text-navy-900">自动采集全局控制</h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-3">
                  <label className="block text-xs font-medium text-slate-700">
                    默认采集间隔（分钟，5~1440）
                    <input
                      type="number"
                      min={5}
                      max={1440}
                      value={ingestionDraft.defaultIntervalMinutes}
                      onChange={(e) =>
                        setIngestionDraft((p) => ({ ...p, defaultIntervalMinutes: Number(e.target.value) }))
                      }
                      className={INPUT_CLASS}
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    失败最大重试次数
                    <input
                      type="number"
                      min={0}
                      max={10}
                      value={ingestionDraft.maxRetries}
                      onChange={(e) =>
                        setIngestionDraft((p) => ({ ...p, maxRetries: Number(e.target.value) }))
                      }
                      className={INPUT_CLASS}
                    />
                  </label>
                  <div className="flex items-end">
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        invoke({ op: "setting.save", key: "ingestion_control", value: ingestionDraft })
                      }
                      className="nexus-btn-primary text-xs"
                    >
                      保存采集策略
                    </button>
                  </div>
                </div>
                <p className="mt-3 text-xs text-slate-500">
                  摘要模式已锁定为 <code>rss_only</code>（仅原始 RSS 摘要）；定时执行器将在阶段 4 接入。
                </p>
              </div>

              <div className="nexus-card overflow-hidden">
                <div className="border-b border-surface-border px-6 py-4">
                  <h2 className="text-base font-semibold text-navy-900">采集任务日志（ingestion_jobs）</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-left text-xs">
                    <thead className="bg-surface-page text-slate-500">
                      <tr>
                        <th className="px-6 py-3 font-medium">开始时间</th>
                        <th className="px-4 py-3 font-medium">来源</th>
                        <th className="px-4 py-3 font-medium">状态</th>
                        <th className="px-4 py-3 font-medium">抓取 / 入库 / 去重 / 重试</th>
                        <th className="px-6 py-3 font-medium">错误</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {snapshot.ingestionJobs.map((job) => (
                        <tr key={job.id}>
                          <td className="px-6 py-3 text-slate-600">{fmtDate(job.started_at)}</td>
                          <td className="px-4 py-3 text-slate-600">
                            {snapshot.sources.find((s) => s.id === job.source_id)?.name ?? "—"}
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-800">{job.status}</td>
                          <td className="px-4 py-3 text-slate-600">
                            {job.fetched_count} / {job.inserted_count} / {job.deduplicated_count} / {job.retry_count}
                          </td>
                          <td className="max-w-xs truncate px-6 py-3 text-red-600">{job.error_message ?? "—"}</td>
                        </tr>
                      ))}
                      {snapshot.ingestionJobs.length === 0 && (
                        <tr>
                          <td colSpan={5} className="px-6 py-10 text-center text-slate-500">
                            暂无采集任务记录（阶段 4 接入 Workers 后自动产生）。
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeModule === "users" && (
            <div className="nexus-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border px-6 py-4">
                <div>
                  <h2 className="text-base font-semibold text-navy-900">用户管理（profiles）</h2>
                  <p className="text-xs text-slate-500">仅管理员可修改角色与状态，受 prevent_privilege_escalation 触发器保护</p>
                </div>
                <input
                  type="search"
                  value={userFilter}
                  onChange={(e) => setUserFilter(e.target.value)}
                  placeholder="按邮箱 / 用户名 / 11 位 ID 搜索"
                  className="w-64 rounded-lg border border-surface-border px-3 py-1.5 text-xs"
                />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] text-left text-xs">
                  <thead className="bg-surface-page text-slate-500">
                    <tr>
                      <th className="px-6 py-3 font-medium">用户</th>
                      <th className="px-4 py-3 font-medium">11 位 ID</th>
                      <th className="px-4 py-3 font-medium">角色</th>
                      <th className="px-4 py-3 font-medium">状态</th>
                      <th className="px-4 py-3 font-medium">注册时间</th>
                      <th className="px-6 py-3 text-right font-medium">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredProfiles.map((p) => {
                      const draft = userDraftById[p.id] ?? { role: p.role, status: p.status };
                      const lockedSuperAdmin = p.role === "super_admin" && admin.role !== "super_admin";
                      return (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="px-6 py-3.5">
                            <p className="font-medium text-slate-800">{p.nickname}（{p.username}）</p>
                            <p className="text-slate-400">{p.email ?? "—"}</p>
                          </td>
                          <td className="px-4 py-3.5 font-mono text-slate-600">{p.user_uid}</td>
                          <td className="px-4 py-3.5">
                            <select
                              disabled={lockedSuperAdmin}
                              value={draft.role}
                              onChange={(e) =>
                                setUserDraftById((prev) => ({
                                  ...prev,
                                  [p.id]: { ...draft, role: e.target.value },
                                }))
                              }
                              className="rounded-lg border border-surface-border bg-white px-2 py-1 text-xs disabled:opacity-50"
                            >
                              <option value="user">user</option>
                              <option value="moderator">moderator</option>
                              <option value="admin">admin</option>
                              <option value="super_admin">super_admin</option>
                            </select>
                          </td>
                          <td className="px-4 py-3.5">
                            <select
                              disabled={lockedSuperAdmin || p.id === admin.id}
                              value={draft.status}
                              onChange={(e) =>
                                setUserDraftById((prev) => ({
                                  ...prev,
                                  [p.id]: { ...draft, status: e.target.value },
                                }))
                              }
                              className="rounded-lg border border-surface-border bg-white px-2 py-1 text-xs disabled:opacity-50"
                            >
                              <option value="active">active</option>
                              <option value="suspended">suspended</option>
                              <option value="banned">banned</option>
                            </select>
                          </td>
                          <td className="px-4 py-3.5 text-slate-500">{fmtDate(p.created_at)}</td>
                          <td className="px-6 py-3.5 text-right">
                            <button
                              type="button"
                              disabled={
                                pending ||
                                lockedSuperAdmin ||
                                (draft.role === p.role && draft.status === p.status)
                              }
                              onClick={() =>
                                confirmThen(
                                  "确认更新用户权限 / 状态？",
                                  `将 ${p.email ?? p.username} 调整为 ${draft.role} / ${draft.status}，并写入审计日志。`,
                                  () =>
                                    invoke({
                                      op: "user.update",
                                      id: p.id,
                                      role: draft.role as "user" | "moderator" | "admin" | "super_admin",
                                      status: draft.status as "active" | "suspended" | "banned",
                                    }),
                                )
                              }
                              className="nexus-btn-primary text-xs disabled:opacity-40"
                            >
                              保存
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeModule === "files" && (
            <div className="space-y-5">
              <div className="nexus-card p-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-navy-900">文件管理（resource_files）</h2>
                    <p className="mt-1 text-xs text-slate-500">
                      当前仅开放管理员上传（单文件上限 500 MB）；真实 R2 直传将在阶段 5 接入，此模块现支持查看、审核流转与删除记录。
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
                {snapshot.files.map((file) => (
                  <div key={file.id} className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
                    <div>
                      <p className="text-sm font-medium text-slate-800">{file.title}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {file.file_name} · {file.version} · SHA-256: {file.sha256_hash.slice(0, 12)} · 下载 {file.download_count}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                        {file.review_status}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          confirmThen("删除此文件记录？", `《${file.title}》记录将被删除并写入审计日志。`, () =>
                            invoke({ op: "file.delete", id: file.id }),
                          )
                        }
                        className={DANGER_BTN}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                {snapshot.files.length === 0 && (
                  <p className="px-6 py-10 text-center text-sm text-slate-500">暂无文件记录。</p>
                )}
              </div>
            </div>
          )}

          {activeModule === "file-review" && (
            <div className="space-y-4">
              {snapshot.files
                .filter((f) => f.review_status === "pending")
                .map((file) => (
                  <div key={file.id} className="nexus-card p-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <h2 className="text-sm font-semibold text-navy-900">{file.title}</h2>
                        <p className="mt-1 text-xs text-slate-500">
                          {file.file_name} · {file.file_ext.toUpperCase()} · {(file.file_size_bytes / 1048576).toFixed(2)} MB · 上传者 {profileMap.get(file.uploader_id)?.nickname ?? file.uploader_id}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-400">SHA-256: {file.sha256_hash}</p>
                      </div>
                      <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
                        待审核
                      </span>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={reviewNoteById[file.id] ?? ""}
                        onChange={(e) =>
                          setReviewNoteById((prev) => ({ ...prev, [file.id]: e.target.value }))
                        }
                        placeholder="审核备注（选填）"
                        className="min-w-[220px] flex-1 rounded-lg border border-surface-border px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          invoke({
                            op: "file.review",
                            id: file.id,
                            reviewStatus: "approved",
                            reviewNote: reviewNoteById[file.id] ?? "",
                          })
                        }
                        className="nexus-btn-primary text-xs"
                      >
                        通过
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          invoke({
                            op: "file.review",
                            id: file.id,
                            reviewStatus: "rejected",
                            reviewNote: reviewNoteById[file.id] ?? "",
                          })
                        }
                        className={DANGER_BTN}
                      >
                        驳回
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          invoke({
                            op: "file.review",
                            id: file.id,
                            reviewStatus: "archived",
                            reviewNote: reviewNoteById[file.id] ?? "",
                          })
                        }
                        className={ROW_BTN}
                      >
                        归档
                      </button>
                    </div>
                  </div>
                ))}
              {snapshot.files.filter((f) => f.review_status === "pending").length === 0 && (
                <div className="nexus-card p-8 text-center text-sm text-slate-500">当前没有待审核文件。</div>
              )}
              {snapshot.files.some((f) => f.review_status !== "pending") && (
                <div className="nexus-card p-5">
                  <h3 className="text-xs font-semibold text-slate-500">历史审核记录</h3>
                  <div className="mt-3 divide-y divide-slate-100 text-xs">
                    {snapshot.files
                      .filter((f) => f.review_status !== "pending")
                      .map((f) => (
                        <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                          <span className="text-slate-700">{f.title}</span>
                          <span className="text-slate-400">
                            {f.review_status} · {fmtDate(f.reviewed_at)} · {f.review_note || "无备注"}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeModule === "reports" && (
            <div className="space-y-4">
              {snapshot.reports.map((report) => (
                <div key={report.id} className="nexus-card p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-navy-900">
                      举报人 {profileMap.get(report.reporter_id)?.nickname ?? report.reporter_id} → 被举报人{" "}
                      {profileMap.get(report.reported_user_id)?.nickname ?? report.reported_user_id}
                    </span>
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-700">
                      {report.status}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-slate-700">{report.reason}</p>
                  <p className="mt-1 text-[11px] text-slate-400">{fmtDate(report.created_at)}</p>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={reportNoteById[report.id] ?? report.resolution_note ?? ""}
                      onChange={(e) =>
                        setReportNoteById((prev) => ({ ...prev, [report.id]: e.target.value }))
                      }
                      placeholder="处置说明（选填）"
                      className="min-w-[220px] flex-1 rounded-lg border border-surface-border px-3 py-1.5 text-xs"
                    />
                    {(["reviewing", "resolved", "dismissed"] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() =>
                          invoke({
                            op: "report.update",
                            id: report.id,
                            status,
                            resolutionNote: reportNoteById[report.id] ?? report.resolution_note ?? "",
                          })
                        }
                        className={ROW_BTN}
                      >
                        {status === "reviewing" ? "标记处理中" : status === "resolved" ? "成立并处置" : "驳回举报"}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              {snapshot.reports.length === 0 && (
                <div className="nexus-card p-8 text-center text-sm text-slate-500">暂无私聊举报记录。</div>
              )}
            </div>
          )}

          {activeModule === "announcements" && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button type="button" onClick={() => openModal("announcement")} className="nexus-btn-primary text-xs">
                  <Plus className="h-4 w-4" /> 发布公告
                </button>
              </div>
              {snapshot.announcements.map((item) => (
                <div key={item.id} className="nexus-card flex flex-wrap items-start justify-between gap-4 p-5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="rounded bg-brand-50 px-2 py-0.5 font-medium text-brand-700">
                        {item.level}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 font-medium ${
                          item.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {item.is_active ? "展示中" : "未启用"}
                      </span>
                      <span className="text-slate-400">{fmtDate(item.starts_at)}</span>
                    </div>
                    <h3 className="mt-2 text-sm font-semibold text-navy-900">{item.title}</h3>
                    <p className="mt-1 text-xs text-slate-600">{item.content}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        invoke({ op: "announcement.update", id: item.id, isActive: !item.is_active })
                      }
                      className={ROW_BTN}
                    >
                      {item.is_active ? "停用" : "启用"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        confirmThen("删除此公告？", `《${item.title}》将被永久删除。`, () =>
                          invoke({ op: "announcement.delete", id: item.id }),
                        )
                      }
                      className={DANGER_BTN}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              {snapshot.announcements.length === 0 && (
                <div className="nexus-card p-8 text-center text-sm text-slate-500">暂无公告。</div>
              )}
            </div>
          )}

          {activeModule === "settings" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="nexus-card p-6">
                <h2 className="text-base font-semibold text-navy-900">站点基础信息（site_identity）</h2>
                <div className="mt-4 space-y-4">
                  <label className="block text-xs font-medium text-slate-700">
                    站点名称
                    <input
                      type="text"
                      value={String(identityDraft.name ?? "")}
                      onChange={(e) => setIdentityDraft((p) => ({ ...p, name: e.target.value }))}
                      className={INPUT_CLASS}
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    站点标语
                    <input
                      type="text"
                      value={String(identityDraft.tagline ?? "")}
                      onChange={(e) => setIdentityDraft((p) => ({ ...p, tagline: e.target.value }))}
                      className={INPUT_CLASS}
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(identityDraft.maintenanceMode)}
                      onChange={(e) =>
                        setIdentityDraft((p) => ({ ...p, maintenanceMode: e.target.checked }))
                      }
                      className="rounded accent-brand-600"
                    />
                    维护模式
                  </label>
                </div>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => invoke({ op: "setting.save", key: "site_identity", value: identityDraft })}
                  className="nexus-btn-primary mt-5 text-xs"
                >
                  保存基础信息
                </button>
              </div>

              <div className="nexus-card p-6">
                <h2 className="text-base font-semibold text-navy-900">上传安全策略（upload_policy）</h2>
                <div className="mt-4 space-y-4">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(uploadPolicyDraft.adminOnlyUpload)}
                      onChange={(e) =>
                        setUploadPolicyDraft((p) => ({ ...p, adminOnlyUpload: e.target.checked }))
                      }
                      className="rounded accent-brand-600"
                    />
                    仅开放管理员上传
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(uploadPolicyDraft.requireManualReview)}
                      onChange={(e) =>
                        setUploadPolicyDraft((p) => ({ ...p, requireManualReview: e.target.checked }))
                      }
                      className="rounded accent-brand-600"
                    />
                    文件需人工审核后公开
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    管理员单文件上限（字节）
                    <input
                      type="number"
                      min={1}
                      value={Number(uploadPolicyDraft.adminMaxSizeBytes)}
                      onChange={(e) =>
                        setUploadPolicyDraft((p) => ({ ...p, adminMaxSizeBytes: Number(e.target.value) }))
                      }
                      className={INPUT_CLASS}
                    />
                  </label>
                </div>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => invoke({ op: "setting.save", key: "upload_policy", value: uploadPolicyDraft })}
                  className="nexus-btn-primary mt-5 text-xs"
                >
                  保存上传策略
                </button>
              </div>
            </div>
          )}

          {activeModule === "logs" && (
            <div className="nexus-card overflow-hidden">
              <div className="border-b border-surface-border px-6 py-4">
                <h2 className="text-base font-semibold text-navy-900">系统审计日志（audit_logs）</h2>
                <p className="text-xs text-slate-500">近 100 条管理员与关键操作记录，按时间倒序</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead className="bg-surface-page text-slate-500">
                    <tr>
                      <th className="px-6 py-3 font-medium">时间</th>
                      <th className="px-4 py-3 font-medium">操作者</th>
                      <th className="px-4 py-3 font-medium">动作</th>
                      <th className="px-4 py-3 font-medium">对象</th>
                      <th className="px-6 py-3 font-medium">元数据</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {snapshot.auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-6 py-3 text-slate-500">{fmtDate(log.created_at)}</td>
                        <td className="px-4 py-3 text-slate-700">
                          {log.actor_id ? profileMap.get(log.actor_id)?.email ?? log.actor_id.slice(0, 8) : "系统"}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-800">{log.action}</td>
                        <td className="px-4 py-3 text-slate-600">
                          {log.target_type}
                          {log.target_id ? ` · ${log.target_id.slice(0, 8)}` : ""}
                        </td>
                        <td className="max-w-xs truncate px-6 py-3 text-slate-400">
                          {Object.keys(log.metadata ?? {}).length ? JSON.stringify(log.metadata) : "—"}
                        </td>
                      </tr>
                    ))}
                    {snapshot.auditLogs.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-6 py-10 text-center text-slate-500">
                          暂无审计日志。
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      {modal === "news" && (
        <Modal title="发布站内新闻（真实入库）" onClose={() => setModal(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              invoke(
                { op: "article.create", ...newsForm },
                () => {
                  setNewsForm((f) => ({
                    ...f,
                    title: "",
                    summary: "",
                    body: "",
                    originalUrl: "",
                    isPinned: false,
                  }));
                  setModal(null);
                },
              );
            }}
            className="mt-4 space-y-4 text-sm"
          >
            <label className="block">
              <span className="text-xs font-medium text-slate-700">新闻标题 *</span>
              <input
                required
                value={newsForm.title}
                onChange={(e) => setNewsForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="请输入新闻标题"
                className={INPUT_CLASS}
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-slate-700">新闻分类</span>
                <select
                  value={newsForm.categoryId}
                  onChange={(e) => setNewsForm((p) => ({ ...p, categoryId: e.target.value }))}
                  className={INPUT_CLASS}
                >
                  {snapshot.categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700">发布状态</span>
                <select
                  value={newsForm.status}
                  onChange={(e) =>
                    setNewsForm((p) => ({ ...p, status: e.target.value as "draft" | "published" }))
                  }
                  className={INPUT_CLASS}
                >
                  <option value="published">立即发布</option>
                  <option value="draft">保存草稿</option>
                </select>
              </label>
            </div>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">原文链接（选填）</span>
              <input
                type="url"
                value={newsForm.originalUrl}
                onChange={(e) => setNewsForm((p) => ({ ...p, originalUrl: e.target.value }))}
                placeholder="https://..."
                className={INPUT_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">新闻简介 *</span>
              <textarea
                required
                rows={2}
                value={newsForm.summary}
                onChange={(e) => setNewsForm((p) => ({ ...p, summary: e.target.value }))}
                className={INPUT_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">站内阅读正文</span>
              <textarea
                rows={5}
                value={newsForm.body}
                onChange={(e) => setNewsForm((p) => ({ ...p, body: e.target.value }))}
                placeholder="按段落换行输入正文..."
                className={INPUT_CLASS}
              />
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={newsForm.isPinned}
                onChange={(e) => setNewsForm((p) => ({ ...p, isPinned: e.target.checked }))}
                className="rounded accent-brand-600"
              />
              发布后置顶至首页头条
            </label>
            <div className="flex justify-end gap-2.5 pt-2">
              <button type="button" onClick={() => setModal(null)} className="nexus-btn-secondary">
                取消
              </button>
              <button type="submit" disabled={pending} className="nexus-btn-primary">
                发布新闻
              </button>
            </div>
          </form>
        </Modal>
      )}

      {modal === "source" && (
        <Modal title="新增新闻来源" onClose={() => setModal(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              invoke({ op: "source.create", ...sourceForm }, () => {
                setSourceForm({
                  name: "",
                  sourceType: "rss",
                  endpointUrl: "",
                  defaultCategoryId: snapshot.categories[0]?.id ?? "",
                  credibilityScore: 70,
                  fetchIntervalMinutes: 30,
                  isEnabled: false,
                });
                setModal(null);
              });
            }}
            className="mt-4 space-y-4 text-sm"
          >
            <label className="block text-xs font-medium text-slate-700">
              来源名称 *
              <input
                required
                value={sourceForm.name}
                onChange={(e) => setSourceForm((p) => ({ ...p, name: e.target.value }))}
                className={INPUT_CLASS}
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-medium text-slate-700">
                协议
                <select
                  value={sourceForm.sourceType}
                  onChange={(e) =>
                    setSourceForm((p) => ({
                      ...p,
                      sourceType: e.target.value as "rss" | "atom" | "api",
                    }))
                  }
                  className={INPUT_CLASS}
                >
                  <option value="rss">RSS</option>
                  <option value="atom">Atom</option>
                  <option value="api">API</option>
                </select>
              </label>
              <label className="block text-xs font-medium text-slate-700">
                默认分类
                <select
                  value={sourceForm.defaultCategoryId}
                  onChange={(e) => setSourceForm((p) => ({ ...p, defaultCategoryId: e.target.value }))}
                  className={INPUT_CLASS}
                >
                  <option value="">不指定</option>
                  {snapshot.categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block text-xs font-medium text-slate-700">
              RSS / API 地址 *
              <input
                required
                type="url"
                value={sourceForm.endpointUrl}
                onChange={(e) => setSourceForm((p) => ({ ...p, endpointUrl: e.target.value }))}
                placeholder="https://example.com/feed.xml"
                className={INPUT_CLASS}
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-medium text-slate-700">
                可信度（0~100）
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={sourceForm.credibilityScore}
                  onChange={(e) =>
                    setSourceForm((p) => ({ ...p, credibilityScore: Number(e.target.value) }))
                  }
                  className={INPUT_CLASS}
                />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                采集间隔（分钟，5~1440）
                <input
                  type="number"
                  min={5}
                  max={1440}
                  value={sourceForm.fetchIntervalMinutes}
                  onChange={(e) =>
                    setSourceForm((p) => ({ ...p, fetchIntervalMinutes: Number(e.target.value) }))
                  }
                  className={INPUT_CLASS}
                />
              </label>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={sourceForm.isEnabled}
                onChange={(e) => setSourceForm((p) => ({ ...p, isEnabled: e.target.checked }))}
                className="rounded accent-brand-600"
              />
              创建后立即启用
            </label>
            <div className="flex justify-end gap-2.5 pt-2">
              <button type="button" onClick={() => setModal(null)} className="nexus-btn-secondary">
                取消
              </button>
              <button type="submit" disabled={pending} className="nexus-btn-primary">
                创建来源
              </button>
            </div>
          </form>
        </Modal>
      )}

      {modal === "category" && (
        <Modal title="新增新闻分类" onClose={() => setModal(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              invoke({ op: "category.create", ...categoryForm }, () => {
                setCategoryForm({ slug: "", name: "", description: "", weight: 1, sortOrder: 100, isEnabled: true });
                setModal(null);
              });
            }}
            className="mt-4 space-y-4 text-sm"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-medium text-slate-700">
                Slug（小写字母/数字/连字符）*
                <input
                  required
                  value={categoryForm.slug}
                  onChange={(e) => setCategoryForm((p) => ({ ...p, slug: e.target.value }))}
                  placeholder="local-news"
                  className={INPUT_CLASS}
                />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                分类名称 *
                <input
                  required
                  value={categoryForm.name}
                  onChange={(e) => setCategoryForm((p) => ({ ...p, name: e.target.value }))}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
            <label className="block text-xs font-medium text-slate-700">
              描述
              <input
                value={categoryForm.description}
                onChange={(e) => setCategoryForm((p) => ({ ...p, description: e.target.value }))}
                className={INPUT_CLASS}
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-medium text-slate-700">
                分类权重（0~10）
                <input
                  type="number"
                  step="0.05"
                  min={0}
                  max={10}
                  value={categoryForm.weight}
                  onChange={(e) => setCategoryForm((p) => ({ ...p, weight: Number(e.target.value) }))}
                  className={INPUT_CLASS}
                />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                排序序号
                <input
                  type="number"
                  value={categoryForm.sortOrder}
                  onChange={(e) => setCategoryForm((p) => ({ ...p, sortOrder: Number(e.target.value) }))}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button type="button" onClick={() => setModal(null)} className="nexus-btn-secondary">
                取消
              </button>
              <button type="submit" disabled={pending} className="nexus-btn-primary">
                创建分类
              </button>
            </div>
          </form>
        </Modal>
      )}

      {modal === "announcement" && (
        <Modal title="发布网站公告" onClose={() => setModal(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              invoke({ op: "announcement.create", ...announcementForm }, () => {
                setAnnouncementForm({
                  title: "",
                  content: "",
                  level: "info",
                  isActive: false,
                  endsAt: "",
                });
                setModal(null);
              });
            }}
            className="mt-4 space-y-4 text-sm"
          >
            <label className="block text-xs font-medium text-slate-700">
              公告标题 *
              <input
                required
                value={announcementForm.title}
                onChange={(e) => setAnnouncementForm((p) => ({ ...p, title: e.target.value }))}
                className={INPUT_CLASS}
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-medium text-slate-700">
                级别
                <select
                  value={announcementForm.level}
                  onChange={(e) =>
                    setAnnouncementForm((p) => ({
                      ...p,
                      level: e.target.value as "info" | "warning" | "maintenance",
                    }))
                  }
                  className={INPUT_CLASS}
                >
                  <option value="info">info</option>
                  <option value="warning">warning</option>
                  <option value="maintenance">maintenance</option>
                </select>
              </label>
              <label className="block text-xs font-medium text-slate-700">
                结束时间（选填）
                <input
                  type="datetime-local"
                  value={announcementForm.endsAt}
                  onChange={(e) =>
                    setAnnouncementForm((p) => ({
                      ...p,
                      endsAt: e.target.value ? new Date(e.target.value).toISOString() : "",
                    }))
                  }
                  className={INPUT_CLASS}
                />
              </label>
            </div>
            <label className="block text-xs font-medium text-slate-700">
              公告内容 *
              <textarea
                required
                rows={4}
                value={announcementForm.content}
                onChange={(e) => setAnnouncementForm((p) => ({ ...p, content: e.target.value }))}
                className={INPUT_CLASS}
              />
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={announcementForm.isActive}
                onChange={(e) => setAnnouncementForm((p) => ({ ...p, isActive: e.target.checked }))}
                className="rounded accent-brand-600"
              />
              创建后立即展示
            </label>
            <div className="flex justify-end gap-2.5 pt-2">
              <button type="button" onClick={() => setModal(null)} className="nexus-btn-secondary">
                取消
              </button>
              <button type="submit" disabled={pending} className="nexus-btn-primary">
                发布公告
              </button>
            </div>
          </form>
        </Modal>
      )}

      {dialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={dialog.title}
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-elevated">
            <h3 className="text-base font-semibold text-navy-900">{dialog.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{dialog.description}</p>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDialog(null)}
                className="nexus-btn-secondary"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  dialog.onConfirm();
                  setDialog(null);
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
