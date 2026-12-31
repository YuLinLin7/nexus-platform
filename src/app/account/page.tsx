import Link from "next/link";
import { Bell, Bookmark, Download, History, Lock, User, UserPlus } from "lucide-react";
import { ProfileEditor } from "@/components/account/ProfileEditor";
import { NewsShell } from "@/components/layout/NewsShell";
import {
  createSupabaseServerClient,
  getProfile,
  isSupabaseConfigured,
} from "@/lib/supabase/server";

function formatDate(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("zh-CN", { hour12: false });
}

export default async function AccountPage() {
  const configured = isSupabaseConfigured();
  const profile = configured ? await getProfile() : null;
  const supabase = configured ? await createSupabaseServerClient() : null;

  const [bookmarksRes, uploadsRes, downloadsRes, notificationsRes] =
    profile && supabase
      ? await Promise.all([
          supabase
            .from("news_bookmarks")
            .select("article_id, created_at")
            .eq("user_id", profile.id)
            .order("created_at", { ascending: false })
            .limit(10),
          supabase
            .from("resource_files")
            .select("id, title, file_ext, review_status, created_at")
            .eq("uploader_id", profile.id)
            .order("created_at", { ascending: false })
            .limit(10),
          supabase
            .from("file_download_logs")
            .select("id, file_id, downloaded_at")
            .eq("user_id", profile.id)
            .order("downloaded_at", { ascending: false })
            .limit(10),
          supabase
            .from("notifications")
            .select("id, title, content, is_read, created_at")
            .eq("user_id", profile.id)
            .order("created_at", { ascending: false })
            .limit(10),
        ])
      : [null, null, null, null];

  const bookmarks = bookmarksRes?.data ?? [];
  const uploads = uploadsRes?.data ?? [];
  const downloads = downloadsRes?.data ?? [];
  const notifications = notificationsRes?.data ?? [];

  return (
    <NewsShell>
      <div className="mx-auto max-w-4xl">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-navy-900">用户中心</h1>
            <p className="mt-1 text-sm text-slate-500">
              {profile
                ? "真实 Supabase 账户已登录；个人数据与权限由服务端 + RLS 强制隔离"
                : "注册需填写头像、用户名与 11 位数字 ID"}
            </p>
          </div>
          {!profile && (
            <Link href="/auth/register" className="nexus-btn-primary text-xs">
              <UserPlus className="h-4 w-4" /> 前往注册
            </Link>
          )}
        </div>

        {profile ? (
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            <section className="nexus-card p-6 md:col-span-1">
              <div className="h-14 w-14 overflow-hidden rounded-full bg-navy-900">
                {profile.avatar_url ? (
                  <img src={profile.avatar_url} alt={profile.nickname} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-white">
                    <User className="h-6 w-6" />
                  </div>
                )}
              </div>
              <h2 className="mt-4 text-base font-semibold text-navy-900">{profile.nickname}</h2>
              <p className="mt-1 text-xs text-slate-500">@{profile.username}</p>
              <dl className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-400">数字 ID</dt>
                  <dd className="font-mono text-slate-700">{profile.user_uid}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-400">邮箱</dt>
                  <dd className="truncate text-slate-700">{profile.email}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-400">角色</dt>
                  <dd className="font-medium text-brand-700">{profile.role}</dd>
                </div>
              </dl>
              <div className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-[11px] font-medium text-emerald-800">
                Auth 状态：已登录
              </div>
            </section>

            <div className="md:col-span-2">
              <ProfileEditor
                nickname={profile.nickname}
                bio={profile.bio}
                avatarUrl={profile.avatar_url}
              />
            </div>

            <section className="nexus-card p-5 md:col-span-1">
              <div className="flex items-center gap-2">
                <Bookmark className="h-4 w-4 text-brand-600" />
                <h3 className="text-sm font-semibold text-navy-900">我的收藏（{bookmarks.length}）</h3>
              </div>
              <ul className="mt-3 space-y-2 text-xs text-slate-600">
                {bookmarks.length === 0 ? (
                  <li className="text-slate-400">暂无收藏记录</li>
                ) : (
                  bookmarks.map((row) => (
                    <li key={row.article_id} className="flex justify-between gap-2">
                      <Link href={`/news/${row.article_id}`} className="truncate hover:text-brand-600">
                        新闻 {row.article_id.slice(0, 8)}
                      </Link>
                      <span className="shrink-0 text-slate-400">{formatDate(row.created_at)}</span>
                    </li>
                  ))
                )}
              </ul>
            </section>

            <section className="nexus-card p-5 md:col-span-1">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-brand-600" />
                <h3 className="text-sm font-semibold text-navy-900">我的上传（{uploads.length}）</h3>
              </div>
              <ul className="mt-3 space-y-2 text-xs text-slate-600">
                {uploads.length === 0 ? (
                  <li className="text-slate-400">暂无上传记录（当前仅管理员可上传）</li>
                ) : (
                  uploads.map((row) => (
                    <li key={row.id} className="flex items-center justify-between gap-2">
                      <span className="truncate">{row.title}</span>
                      <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px]">{row.review_status}</span>
                    </li>
                  ))
                )}
              </ul>
            </section>

            <section className="nexus-card p-5 md:col-span-1">
              <div className="flex items-center gap-2">
                <Download className="h-4 w-4 text-brand-600" />
                <h3 className="text-sm font-semibold text-navy-900">我的下载（{downloads.length}）</h3>
              </div>
              <ul className="mt-3 space-y-2 text-xs text-slate-600">
                {downloads.length === 0 ? (
                  <li className="text-slate-400">暂无下载记录</li>
                ) : (
                  downloads.map((row) => (
                    <li key={row.id} className="flex justify-between gap-2">
                      <span className="truncate">文件 {row.file_id.slice(0, 8)}</span>
                      <span className="shrink-0 text-slate-400">{formatDate(row.downloaded_at)}</span>
                    </li>
                  ))
                )}
              </ul>
            </section>

            <section className="nexus-card p-5 md:col-span-3">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-brand-600" />
                <h3 className="text-sm font-semibold text-navy-900">消息通知（{notifications.length}）</h3>
              </div>
              <ul className="mt-3 space-y-2 text-xs text-slate-600">
                {notifications.length === 0 ? (
                  <li className="text-slate-400">暂无通知</li>
                ) : (
                  notifications.map((row) => (
                    <li key={row.id} className="flex justify-between gap-3 border-b border-slate-100 pb-2 last:border-0">
                      <span className={row.is_read ? "text-slate-500" : "font-semibold text-navy-900"}>
                        {row.title} {row.content && `· ${row.content}`}
                      </span>
                      <span className="shrink-0 text-slate-400">{formatDate(row.created_at)}</span>
                    </li>
                  ))
                )}
              </ul>
            </section>
          </div>
        ) : (
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            <section className="nexus-card p-6 md:col-span-1">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-navy-900 text-white">
                <User className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-navy-900">
                {configured ? "未登录访客" : "Auth 未配置"}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                {configured
                  ? "请登录已有账户，或注册新账户（需头像、用户名与 11 位数字 ID）。"
                  : "环境变量 NEXT_PUBLIC_SUPABASE_URL / ANON_KEY 尚未生效，严禁使用虚假登录冒充真实会话。"}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href="/auth/login" className="nexus-btn-primary text-xs">
                  登录
                </Link>
                <Link href="/auth/register" className="nexus-btn-secondary text-xs">
                  注册
                </Link>
              </div>
              <div className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800">
                Auth 状态：{configured ? "已配置 · 未登录" : "未配置"}
              </div>
            </section>

            <section className="grid gap-4 sm:grid-cols-2 md:col-span-2">
              {[
                { icon: Bookmark, title: "我的收藏", desc: "登录后在站内阅读与收藏新闻。" },
                { icon: History, title: "阅读历史", desc: "登录后自动记录站内阅读时间。" },
                { icon: Download, title: "我的下载", desc: "记录授权签发的 R2 文件下载历史。" },
                { icon: Bell, title: "消息通知", desc: "接收系统公告与安全提醒。" },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="nexus-card p-5">
                    <Icon className="h-5 w-5 text-brand-600" />
                    <h3 className="mt-3 text-sm font-semibold text-navy-900">{item.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">{item.desc}</p>
                  </div>
                );
              })}
            </section>
          </div>
        )}

        <div className="nexus-card mt-6 flex items-start gap-3 p-5 text-xs leading-relaxed text-slate-600">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-navy-900" />
          <p>
            <strong>权限说明：</strong>普通用户无法在个人中心上传文件（目前仅开放管理员上传，单文件上限 500 MB；后续开放普通用户时默认 100 MB），也无法自行修改管理员角色；管理后台由 middleware 与服务端双重校验。
          </p>
        </div>
      </div>
    </NewsShell>
  );
}
