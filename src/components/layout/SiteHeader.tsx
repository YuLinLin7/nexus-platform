"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Bell,
  Bookmark,
  ChevronDown,
  FileUp,
  LogIn,
  Search,
  Shield,
  User,
  Menu,
  X,
} from "lucide-react";
import { SIDEBAR_MAIN_LINKS } from "@/config/navigation";

interface SiteHeaderProps {
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
}

export function SiteHeader({ searchQuery = "", onSearchChange }: SiteHeaderProps) {
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-surface-border bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* 左侧品牌 + 主导航（私聊未开发，不设入口） */}
        <div className="flex items-center gap-7">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-900 text-sm font-bold tracking-wider text-white">
              N
            </span>
            <span className="text-lg font-bold tracking-[0.14em] text-navy-900">
              NEXUS
            </span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="主导航">
            {SIDEBAR_MAIN_LINKS.slice(0, 3).map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-navy-900"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        {/* 中部搜索框 */}
        <div className="hidden max-w-md flex-1 lg:block">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange?.(e.target.value)}
              placeholder="搜索新闻标题、来源或关键词..."
              className="w-full rounded-lg border border-surface-border bg-surface-page py-2 pl-9 pr-4 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </label>
        </div>

        {/* 右侧：登录入口 + 用户头像下拉菜单（不含私聊入口） */}
        <div className="flex items-center gap-2.5">
          <Link
            href="#auth-preview"
            className="hidden items-center gap-1.5 rounded-lg border border-surface-border bg-white px-3.5 py-2 text-sm font-medium text-navy-900 transition-colors hover:bg-slate-50 sm:inline-flex"
          >
            <LogIn className="h-4 w-4 text-brand-600" />
            登录 / 注册
          </Link>

          <div className="relative">
            <button
              type="button"
              onClick={() => setAvatarOpen((v) => !v)}
              aria-expanded={avatarOpen}
              aria-label="用户菜单"
              className="flex items-center gap-2 rounded-full border border-surface-border bg-surface-page p-1 pr-2.5 transition-colors hover:border-slate-300"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-navy-900 text-xs font-semibold text-white">
                <User className="h-3.5 w-3.5" />
              </span>
              <span className="hidden text-xs font-medium text-slate-700 sm:inline">
                账户菜单
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>

            {avatarOpen && (
              <div
                className="absolute right-0 mt-2 w-60 rounded-xl border border-surface-border bg-white p-1.5 shadow-elevated"
                role="menu"
              >
                <div className="border-b border-slate-100 px-3 py-2">
                  <p className="text-xs font-semibold text-navy-900">访客预览状态</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Supabase Auth 尚未配置（阶段 3 接入）
                  </p>
                </div>
                <div className="py-1">
                  <a href="#auth-preview" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
                    <User className="h-4 w-4 text-slate-400" /> 个人资料与设置
                  </a>
                  <a href="#news-feed" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
                    <Bookmark className="h-4 w-4 text-slate-400" /> 我的收藏与历史
                  </a>
                  <a href="#resources" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
                    <FileUp className="h-4 w-4 text-slate-400" /> 我的上传与下载
                  </a>
                  <a href="#auth-preview" className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
                    <span className="flex items-center gap-2.5">
                      <Bell className="h-4 w-4 text-slate-400" /> 消息通知
                    </span>
                    <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                      未接入
                    </span>
                  </a>
                </div>
                <div className="border-t border-slate-100 pt-1">
                  <Link
                    href="/admin"
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-navy-900 hover:bg-slate-100"
                  >
                    <Shield className="h-4 w-4 text-brand-600" /> 站长管理后台（原型）
                  </Link>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-surface-border text-slate-600 md:hidden"
            aria-label="展开菜单"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* 移动端折叠菜单 */}
      {mobileMenuOpen && (
        <div className="border-t border-surface-border bg-white px-4 pb-4 pt-3 md:hidden">
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange?.(e.target.value)}
              placeholder="搜索新闻..."
              className="w-full rounded-lg border border-surface-border bg-surface-page py-2 pl-9 pr-3 text-sm"
            />
          </div>
          <nav className="flex flex-col gap-1">
            {SIDEBAR_MAIN_LINKS.slice(0, 3).map((item) => (
              <Link
                key={item.label}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/admin"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-lg px-3 py-2 text-sm font-medium text-brand-600 hover:bg-brand-50"
            >
              管理后台原型 →
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
