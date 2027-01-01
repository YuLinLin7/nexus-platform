"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, CheckCircle2, ImagePlus } from "lucide-react";
import { registerAction } from "@/app/actions/auth";
import { NewsShell } from "@/components/layout/NewsShell";
import { isSupabaseConfigured } from "@/lib/supabase/client";

const USERNAME_RE = /^[A-Za-z0-9_\u4e00-\u9fa5]{3,20}$/;
const UID_RE = /^\d{11}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterPage() {
  const configured = isSupabaseConfigured();
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarName, setAvatarName] = useState<string>("");
  const [userUid, setUserUid] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("头像仅支持 PNG、JPG 或 WEBP 图片格式。");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError("头像图片大小不能超过 2 MB。");
      return;
    }
    setError(null);
    setAvatarFile(file);
    setAvatarName(file.name);
    const reader = new FileReader();
    reader.onload = () => setAvatarPreview(String(reader.result));
    reader.readAsDataURL(file);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSuccess(null);

    if (!avatarFile) {
      setError("请先上传用户头像（必填，PNG/JPG/WEBP，≤ 2 MB）。");
      return;
    }
    if (!USERNAME_RE.test(username.trim())) {
      setError("用户名须为 3~20 位，仅支持中文、字母、数字与下划线。");
      return;
    }
    if (!UID_RE.test(userUid.trim())) {
      setError("用户 ID 必须为严格的 11 位纯数字。");
      return;
    }
    if (!EMAIL_RE.test(email.trim())) {
      setError("请输入有效的电子邮箱地址。");
      return;
    }
    if (password.length < 8) {
      setError("密码长度至少需要 8 位。");
      return;
    }

    const formData = new FormData(e.currentTarget);
    formData.set("avatar", avatarFile);
    setError(null);
    startTransition(async () => {
      try {
        const result = await registerAction(formData);
        if (result?.error) setError(result.error);
        if (result?.success) setSuccess(result.success);
      } catch {
        setError("提交失败：请求未能完成，请确认头像不超过 2 MB 后重试；若仍失败请稍后再试。");
      }
    });
  }

  return (
    <NewsShell>
      <div className="mx-auto max-w-lg">
        <Link
          href="/account"
          className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-navy-900"
        >
          <ArrowLeft className="h-4 w-4" /> 返回用户中心
        </Link>

        <form onSubmit={handleSubmit} noValidate className="nexus-card p-6 sm:p-8">
          <h1 className="text-xl font-bold text-navy-900">注册 NEXUS 账户</h1>
          <p className="mt-1 text-xs text-slate-500">
            注册必须提供<strong>头像</strong>、<strong>用户名</strong>与<strong>11 位纯数字 ID</strong>（数据库唯一约束）。
          </p>

          {!configured && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Supabase 环境变量尚未配置，当前仅可做前端字段校验，不会创建真实账号。请在 .env.local 填入 Project URL、Publishable key 与 Service Role Key 后刷新页面。
              </span>
            </div>
          )}

          <div className="mt-6 space-y-4">
            <div>
              <span className="text-xs font-semibold text-slate-700">用户头像 *</span>
              <div className="mt-2 flex items-center gap-4">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-dashed border-slate-300 bg-surface-page text-slate-400">
                  {avatarPreview ? (
                    <img src={avatarPreview} alt="头像预览" className="h-full w-full object-cover" />
                  ) : (
                    <ImagePlus className="h-6 w-6" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <label className="nexus-btn-secondary cursor-pointer px-3 py-1.5 text-xs">
                    选择头像图片
                    <input
                      type="file"
                      name="avatar"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleAvatarChange}
                      className="sr-only"
                    />
                  </label>
                  <p className="mt-1 truncate text-[11px] text-slate-400">
                    {avatarName || "支持 PNG / JPG / WEBP，大小不超过 2 MB"}
                  </p>
                </div>
              </div>
            </div>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">用户名 *</span>
              <input
                type="text"
                name="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="3~20 位（中文/字母/数字/下划线，全站唯一）"
                className="mt-1 w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">11 位数字 ID *</span>
              <input
                type="text"
                name="user_uid"
                inputMode="numeric"
                maxLength={11}
                value={userUid}
                onChange={(e) => setUserUid(e.target.value.replace(/\D/g, "").slice(0, 11))}
                placeholder="请输入 11 位纯数字（如 10020260001）"
                className="mt-1 w-full rounded-lg border border-surface-border px-3 py-2 font-mono text-sm tracking-wider focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
              <span className="mt-1 block text-[11px] text-slate-400">
                当前已输入 {userUid.length} / 11 位数字（数据库层强制正则校验与唯一索引）
              </span>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">电子邮箱 *</span>
              <input
                type="email"
                name="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">登录密码 *</span>
              <input
                type="password"
                name="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="至少 8 位"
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
              <span>{success} <Link href="/auth/login" className="font-semibold underline">前往登录</Link></span>
            </div>
          )}

          <button type="submit" disabled={pending} className="nexus-btn-primary mt-6 w-full py-2.5 disabled:opacity-60">
            {pending ? "提交中..." : configured ? "创建账户并发送验证邮件" : "验证表单（待接入 Supabase Auth）"}
          </button>

          <div className="mt-4 text-center text-xs text-slate-500">
            已有账号？<Link href="/auth/login" className="font-medium text-brand-600 hover:underline">直接登录</Link>
          </div>
        </form>
      </div>
    </NewsShell>
  );
}
