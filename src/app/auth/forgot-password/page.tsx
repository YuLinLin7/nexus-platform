"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, CheckCircle2, Mail } from "lucide-react";
import { forgotPasswordAction } from "@/app/actions/auth";
import { NewsShell } from "@/components/layout/NewsShell";

export default function ForgotPasswordPage() {
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await forgotPasswordAction(formData);
      if (result?.error) setError(result.error);
      if (result?.success) setSuccess(result.success);
    });
  }

  return (
    <NewsShell>
      <div className="mx-auto max-w-md">
        <Link
          href="/auth/login"
          className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-navy-900"
        >
          <ArrowLeft className="h-4 w-4" /> 返回登录
        </Link>

        <form onSubmit={handleSubmit} className="nexus-card p-6 sm:p-8">
          <h1 className="text-xl font-bold text-navy-900">找回密码</h1>
          <p className="mt-1 text-xs text-slate-500">输入注册邮箱，我们会发送密码重置链接。</p>

          <label className="mt-6 block">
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
            <Mail className="h-4 w-4" /> {pending ? "发送中..." : "发送重置邮件"}
          </button>
        </form>
      </div>
    </NewsShell>
  );
}
