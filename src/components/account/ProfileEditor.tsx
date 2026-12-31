"use client";

import { useState, useTransition } from "react";
import { AlertCircle, CheckCircle2, ImagePlus, Save } from "lucide-react";
import { updateProfileAction } from "@/app/actions/auth";

interface ProfileEditorProps {
  nickname: string;
  bio: string;
  avatarUrl: string;
}

export function ProfileEditor({ nickname, bio, avatarUrl }: ProfileEditorProps) {
  const [preview, setPreview] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0];
    if (!selected) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(selected.type)) {
      setError("头像仅支持 PNG / JPG / WEBP。");
      return;
    }
    if (selected.size > 2 * 1024 * 1024) {
      setError("头像不能超过 2 MB。");
      return;
    }
    setError(null);
    setFile(selected);
    const reader = new FileReader();
    reader.onload = () => setPreview(String(reader.result));
    reader.readAsDataURL(selected);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const formData = new FormData(e.currentTarget);
    if (file) formData.set("avatar", file);
    startTransition(async () => {
      const result = await updateProfileAction(formData);
      if (result?.error) setError(result.error);
      if (result?.success) setSuccess(result.success);
    });
  }

  return (
    <form onSubmit={handleSubmit} className="nexus-card p-6">
      <h2 className="text-base font-semibold text-navy-900">编辑个人资料</h2>
      <p className="mt-1 text-xs text-slate-500">可修改昵称、简介与头像；角色与账号状态由服务端锁定。</p>

      <div className="mt-5 flex items-center gap-4">
        <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full bg-navy-900">
          {(preview ?? avatarUrl) ? (
            <img src={preview ?? avatarUrl} alt="头像" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-sm font-bold text-white">
              {nickname.slice(0, 1)}
            </div>
          )}
        </div>
        <label className="nexus-btn-secondary cursor-pointer px-3 py-1.5 text-xs">
          <ImagePlus className="h-3.5 w-3.5" /> 更换头像
          <input
            type="file"
            name="avatar"
            accept="image/png,image/jpeg,image/webp"
            onChange={onFileChange}
            className="sr-only"
          />
        </label>
      </div>

      <div className="mt-5 space-y-4">
        <label className="block">
          <span className="text-xs font-semibold text-slate-700">昵称 *</span>
          <input
            type="text"
            name="nickname"
            defaultValue={nickname}
            required
            minLength={2}
            maxLength={30}
            className="mt-1 w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
          />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-slate-700">个人简介</span>
          <textarea
            name="bio"
            defaultValue={bio}
            rows={3}
            maxLength={300}
            placeholder="介绍一下自己（选填）"
            className="mt-1 w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
          />
        </label>
      </div>

      {error && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> <span>{success}</span>
        </div>
      )}

      <button type="submit" disabled={pending} className="nexus-btn-primary mt-5 text-xs disabled:opacity-60">
        <Save className="h-4 w-4" /> {pending ? "保存中..." : "保存资料"}
      </button>
    </form>
  );
}
