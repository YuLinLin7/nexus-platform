"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, KeyRound } from "lucide-react";
import { resetPasswordAction } from "@/app/actions/auth";
import { NewsShell } from "@/components/layout/NewsShell";

export default function ResetPasswordPage() {
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await resetPasswordAction(formData);
      if (result?.error) setError(result.error);
      if (result?.success) setSuccess(result.success);
    });
  }

  return (
    <NewsShell>
      <div className="mx-auto max-w-md">
        <form onSubmit={handleSubmit} className="nexus-card p-6 sm:p-8">
          <h1 className="text-xl font-bold text-navy-900">重设密码</h1>
          <p className="mt-1 text-xs text-slate-500">
            通过邮件重置链接进入此页后，设置新的登录密码（至少 8 位）。
          </p>

          <label className="mt-6 block">
            <span className="text-xs font-semibold text-slate-700">新密码 *</span>
            <input
              type="password"
              name="password"
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="至少 8 位"
              className="mt-1 w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </label>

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
            <KeyRound className="h-4 w-4" /> {pending ? "保存中..." : "确认重设密码"}
          </button>

          <div className="mt-4 text-center text-xs">
            <Link href={success ? "/auth/login" : "/"} className="text-brand-600 hover:underline">
              {success ? "前往登录" : "返回首页"}
            </Link>
          </div>
        </form>
      </div>
    </NewsShell>
  );
}
