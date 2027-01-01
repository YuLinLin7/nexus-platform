"use client";

import { createContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  FolderArchive,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  Newspaper,
  Search,
  Shield,
  User,
  X,
} from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { useChat } from "@/components/chat/ChatProvider";
import { PREVIEW_BANNER_TEXT } from "@/data/prototype-preview";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";

/** 向内容区暴露左侧边栏展开/收起状态，供新闻网格按可用宽度切换列数 */
export const SidebarStateContext = createContext<{ collapsed: boolean }>({ collapsed: false });

interface ShellUser {
  id: string;
  nickname: string;
  avatarUrl: string;
  role: string;
  email: string;
}

interface NewsShellProps {
  children: React.ReactNode;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
}

export function NewsShell({
  children,
  searchQuery = "",
  onSearchChange,
}: NewsShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [shellUser, setShellUser] = useState<ShellUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const { unreadCount } = useChat();

  const configured = isSupabaseConfigured();
  const isAdmin = configured && shellUser && ["admin", "super_admin"].includes(shellUser.role);
  const showAdminEntry = !configured || Boolean(isAdmin);
  const isHome = pathname === "/";

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setAuthReady(true);
      return;
    }
    let active = true;
    async function loadUser() {
      const { data } = await supabase!.auth.getUser();
      if (!active) return;
      if (!data.user) {
        setShellUser(null);
        setAuthReady(true);
        return;
      }
      const { data: profile } = await supabase!
        .from("profiles")
        .select("nickname, avatar_url, role")
        .eq("id", data.user.id)
        .maybeSingle();
      if (!active) return;
      setShellUser({
        id: data.user.id,
        nickname: profile?.nickname ?? data.user.email?.split("@")[0] ?? "NEXUS 用户",
        avatarUrl: profile?.avatar_url ?? "",
        role: profile?.role ?? "user",
        email: data.user.email ?? "",
      });
      setAuthReady(true);
    }
    loadUser();
    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      loadUser();
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return (
    <div className="min-h-screen bg-surface-page text-slate-900">
      <div className="flex min-h-screen">
        {/* 移动端遮罩 */}
        {mobileOpen && (
          <div
            className="fixed inset-0 z-40 bg-navy-950/45 lg:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}

        {/* 左侧可收起功能边栏 */}
        <aside
          className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-surface-border bg-white transition-all duration-200 lg:sticky lg:top-0 lg:z-30 lg:h-screen ${
            collapsed ? "lg:w-[72px]" : "lg:w-60"
          } ${mobileOpen ? "w-64 translate-x-0" : "w-64 -translate-x-full lg:translate-x-0"}`}
          aria-label="左侧功能边栏"
        >
          {/* 边栏顶部品牌与收起按钮 */}
          <div
            className={`flex h-16 items-center border-b border-surface-border ${
              collapsed ? "justify-center px-2" : "justify-between px-4"
            }`}
          >
            {!collapsed && (
              <Link href="/" className="flex items-center gap-2.5 overflow-hidden">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-navy-900 text-sm font-bold text-white">
                  N
                </span>
                <span className="text-base font-extrabold tracking-[0.14em] text-navy-900">
                  NEXUS
                </span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              title={collapsed ? "展开边栏" : "收起边栏"}
              aria-label={collapsed ? "展开边栏" : "收起边栏"}
              className={`hidden items-center justify-center rounded-lg border border-surface-border text-slate-500 transition-colors hover:bg-slate-100 hover:text-navy-900 lg:inline-flex ${
                collapsed ? "h-9 w-9 bg-navy-900 border-navy-900 text-white hover:bg-navy-800 hover:text-white" : "h-7 w-7"
              }`}
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="关闭边栏"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-4">
            {/* 核心功能入口（精简结构：已移除新闻频道） */}
            <div className="space-y-1">
              {!collapsed && (
                <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  平台功能
                </p>
              )}
              <Link
                href="/"
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                  isHome
                    ? "bg-navy-900 text-white"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Newspaper className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">新闻首页</span>}
              </Link>
              <Link
                href="/resources"
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                  pathname.startsWith("/resources")
                    ? "bg-navy-900 text-white"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <FolderArchive className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">文件资源中心</span>}
              </Link>
              <Link
                href="/messages"
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                  pathname.startsWith("/messages")
                    ? "bg-navy-900 text-white"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span className="relative shrink-0">
                  <MessageSquare className="h-4 w-4" />
                  {unreadCount > 0 && collapsed && (
                    <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-red-500 ring-2 ring-white" />
                  )}
                </span>
                {!collapsed && (
                  <>
                    <span className="truncate">私信对话</span>
                    {unreadCount > 0 && (
                      <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white">
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    )}
                  </>
                )}
              </Link>
              <Link
                href="/account"
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                  pathname.startsWith("/account")
                    ? "bg-navy-900 text-white"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <User className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">用户中心</span>}
              </Link>
            </div>
          </div>

          {/* 边栏底部：站长管理后台入口（接入 Supabase 后仅管理员可见） */}
          {showAdminEntry && (
            <div className="border-t border-surface-border p-3">
              <Link
                href="/admin"
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2.5 rounded-lg bg-surface-subtle px-2.5 py-2 text-sm font-medium text-navy-900 transition-colors hover:bg-brand-50 hover:text-brand-700 ${
                  collapsed ? "justify-center" : ""
                }`}
                title="站长管理后台"
              >
                <Shield className="h-4 w-4 shrink-0 text-brand-600" />
                {!collapsed && <span className="truncate">站长管理后台</span>}
              </Link>
            </div>
          )}
        </aside>

        {/* 右侧主新闻区 */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* 透明状态提示栏（置于右侧主区域，避免将左侧粘性边栏底部顶出视口） */}
          <div className="bg-navy-950 px-4 py-1.5 text-center text-[11px] text-slate-200 sm:text-xs">
            {PREVIEW_BANNER_TEXT}
          </div>

          {/* 精简顶栏：侧栏开关 + 搜索 + 登录 + 账户头像菜单（私聊未开发，不设入口） */}
          <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-surface-border bg-white/95 px-4 backdrop-blur-md sm:px-6 lg:px-8">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="展开侧边栏"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-surface-border text-slate-600 hover:bg-slate-50 lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>

              <Link href="/" className="text-base font-extrabold tracking-[0.14em] text-navy-900 lg:hidden">
                NEXUS
              </Link>

              {onSearchChange ? (
                <label className="relative hidden max-w-lg flex-1 sm:block">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="搜索新闻标题、简介或来源..."
                    className="w-full rounded-lg border border-surface-border bg-surface-page py-2 pl-9 pr-4 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                </label>
              ) : (
                <div className="hidden text-sm font-medium text-slate-500 sm:block">
                  NEXUS 新闻阅读与数字资源平台
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              {!(authReady && shellUser) && (
                <Link
                  href="/auth/login"
                  className="hidden items-center gap-1.5 rounded-lg border border-surface-border bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 transition-colors hover:bg-slate-50 sm:inline-flex"
                >
                  <LogIn className="h-3.5 w-3.5 text-brand-600" /> 注册 / 登录
                </Link>
              )}

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAvatarOpen((v) => !v)}
                  aria-expanded={avatarOpen}
                  aria-label={
                    unreadCount > 0
                      ? `账户菜单（${unreadCount} 条未读私信）`
                      : shellUser
                        ? `账户菜单（${shellUser.nickname}）`
                        : "账户菜单"
                  }
                  className="relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-navy-900 text-xs font-bold text-white ring-2 ring-transparent transition-all hover:ring-brand-500/30"
                >
                  {shellUser?.avatarUrl ? (
                    <img
                      src={shellUser.avatarUrl}
                      alt={shellUser.nickname}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>{shellUser ? shellUser.nickname.slice(0, 1).toUpperCase() : "U"}</span>
                  )}
                  {unreadCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white"
                    />
                  )}
                </button>

                {avatarOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setAvatarOpen(false)}
                    />
                    <div
                      className="absolute right-0 z-20 mt-2 w-60 rounded-xl border border-surface-border bg-white p-1.5 shadow-elevated"
                      role="menu"
                    >
                      <div className="border-b border-slate-100 px-3 py-2">
                        <p className="truncate text-xs font-semibold text-navy-900">
                          {shellUser ? shellUser.nickname : "访客预览状态"}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">
                          {shellUser
                            ? shellUser.email
                            : configured
                              ? "未登录，请注册或登录"
                              : "Supabase 待配置，当前为 UI 预览"}
                        </p>
                      </div>
                      <div className="py-1">
                        <Link
                          href="/account"
                          onClick={() => setAvatarOpen(false)}
                          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                        >
                          <User className="h-4 w-4 text-slate-400" /> 个人资料与设置
                        </Link>
                        <Link
                          href="/account"
                          onClick={() => setAvatarOpen(false)}
                          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                        >
                          <Bookmark className="h-4 w-4 text-slate-400" /> 我的收藏与阅读历史
                        </Link>
                        <Link
                          href="/account"
                          onClick={() => setAvatarOpen(false)}
                          className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                        >
                          <span className="flex items-center gap-2.5">
                            <Bell className="h-4 w-4 text-slate-400" /> 消息通知
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                            {configured ? "站内" : "未接入"}
                          </span>
                        </Link>
                      </div>
                      {showAdminEntry && (
                        <div className="border-t border-slate-100 pt-1">
                          <Link
                            href="/admin"
                            onClick={() => setAvatarOpen(false)}
                            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-navy-900 hover:bg-slate-100"
                          >
                            <Shield className="h-4 w-4 text-brand-600" /> 站长管理后台
                          </Link>
                        </div>
                      )}
                      {shellUser ? (
                        <form action={logoutAction} className="border-t border-slate-100 pt-1">
                          <button
                            type="submit"
                            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50"
                          >
                            <LogOut className="h-4 w-4" /> 退出登录
                          </button>
                        </form>
                      ) : (
                        <div className="border-t border-slate-100 pt-1">
                          <Link
                            href="/auth/register"
                            onClick={() => setAvatarOpen(false)}
                            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-brand-600 hover:bg-brand-50"
                          >
                            <LogIn className="h-4 w-4" /> 注册 / 登录
                          </Link>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </header>

          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
            <SidebarStateContext.Provider value={{ collapsed }}>
              {children}
            </SidebarStateContext.Provider>
          </main>

          <footer className="mt-10 border-t border-surface-border bg-white px-4 py-5 text-center text-xs text-slate-500 sm:px-6">
            © 2026 NEXUS · 外部新闻保留原文出处 · 采集模式：原始 RSS 摘要 · 文件上传当前仅限管理员（上限 500 MB）
          </footer>
        </div>
      </div>
    </div>
  );
}
