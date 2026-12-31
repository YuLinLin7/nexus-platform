"use client";

import { Suspense, useState, useTransition } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, CheckCircle2, LogIn } from "lucide-react";
import { loginAction } from "@/app/actions/auth";
import { NewsShell } from "@/components/layout/NewsShell";

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-md p-8 text-sm text-slate-500">加载登录表单...</div>}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const searchParams = useSearchParams();
  const next = searchParams.get("next") ?? "/account";
  const verifyFailed = searchParams.get("error") === "verify_failed";
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const formData = new FormData(e.currentTarget);
    formData.set("next", next);
    startTransition(async () => {
      const result = await loginAction(formData);
      if (result?.error) setError(result.error);
      if (result?.success) setSuccess(result.success);
    });
  }

  return (
    <NewsShell>
      <div className="mx-auto max-w-md">
        <Link
          href="/"
          className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-navy-900"
        >
          <ArrowLeft className="h-4 w-4" /> 返回新闻首页
        </Link>

        <form onSubmit={handleSubmit} className="nexus-card p-6 sm:p-8">
          <h1 className="text-xl font-bold text-navy-900">登录 NEXUS</h1>
          <p className="mt-1 text-xs text-slate-500">使用注册邮箱与密码登录，未验证邮箱可能无法登录。</p>

          {verifyFailed && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>邮箱验证链接无效或已过期，请重新登录以发送新的验证邮件。</span>
            </div>
          )}

          <div className="mt-6 space-y-4">
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">电子邮箱 *</span>
              <input
                type="email"
                name="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                className="mt-1 w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">登录密码 *</span>
              <input
                type="password"
                name="password"
                required
                autoComplete="current-password"
                placeholder="请输入密码"
                className="mt-1 w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </label>
          </div>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {success && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          <button type="submit" disabled={pending} className="nexus-btn-primary mt-6 w-full py-2.5 disabled:opacity-60">
            <LogIn className="h-4 w-4" /> {pending ? "登录中..." : "登录"}
          </button>

          <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
            <Link href="/auth/forgot-password" className="hover:text-brand-600">
              忘记密码？
            </Link>
            <Link href="/auth/register" className="hover:text-brand-600">
              还没有账号？去注册
            </Link>
          </div>
        </form>
      </div>
    </NewsShell>
  );
}
