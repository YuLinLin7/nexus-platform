import Link from "next/link";
import { getServerServiceStatus } from "@/lib/supabase/server";

export function SiteFooter() {
  const services = getServerServiceStatus();
  return (
    <footer className="mt-16 border-t border-surface-border bg-navy-900 text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">
                N
              </span>
              <span className="text-lg font-bold tracking-[0.14em] text-white">NEXUS</span>
            </div>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-400">
              个人新闻资讯与数字资源共享平台。坚持可信来源追溯、服务端零信任权限隔离与合规自动采集设计。
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              平台导航
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link href="/" className="hover:text-white">首页</Link></li>
              <li><a href="#news-feed" className="hover:text-white">新闻中心</a></li>
              <li><a href="#resources" className="hover:text-white">文件资源中心</a></li>
              <li><Link href="/admin" className="hover:text-white">站长管理后台</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              第三方服务配置状态
            </h3>
            <ul className="mt-3 space-y-2 text-xs">
              {services.map((svc) => (
                <li key={svc.key} className="flex items-center justify-between gap-2">
                  <span className="text-slate-300">{svc.label}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      svc.configured
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    {svc.configured ? "已配置" : "未配置"}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center">
          <p>© 2026 NEXUS · 真实 Supabase 数据接入版</p>
          <p>安全原则：所有新闻保留原文出处 · 文件审核通过后方可公开下载</p>
        </div>
      </div>
    </footer>
  );
}
