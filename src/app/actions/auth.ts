"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  createSupabaseServerClient,
  getSupabaseAdminClient,
  isSupabaseConfigured,
} from "@/lib/supabase/server";

const USERNAME_RE = /^[A-Za-z0-9_\u4e00-\u9fa5]{3,20}$/;
const UID_RE = /^\d{11}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const AVATAR_TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export interface AuthActionResult {
  error?: string;
  success?: string;
}

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/account";
  return raw;
}

async function uploadAvatarToBucket(
  file: File,
  ownerFolder: string,
): Promise<{ url?: string; error?: string }> {
  if (!AVATAR_TYPES.includes(file.type)) {
    return { error: "头像仅支持 PNG、JPG 或 WEBP 图片格式。" };
  }
  if (file.size === 0 || file.size > MAX_AVATAR_BYTES) {
    return { error: "头像图片大小必须在 1 B ~ 2 MB 之间。" };
  }

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return { error: "缺少 SUPABASE_SERVICE_ROLE_KEY，无法上传头像到 avatars 存储桶。" };
  }

  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${ownerFolder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await admin.storage
    .from("avatars")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) {
    return {
      error: `头像上传失败：${error.message}。请确认已执行 supabase/migrations/20261231225000_avatars_storage.sql 创建 avatars 存储桶。`,
    };
  }
  const { data } = admin.storage.from("avatars").getPublicUrl(path);
  return { url: data.publicUrl };
}

export async function registerAction(formData: FormData): Promise<AuthActionResult> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase 环境变量尚未配置，不能创建真实账号。" };
  }

  const avatar = formData.get("avatar");
  const username = String(formData.get("username") ?? "").trim();
  const userUid = String(formData.get("user_uid") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!(avatar instanceof File) || avatar.size === 0) {
    return { error: "请上传用户头像（必填，PNG/JPG/WEBP，≤ 2 MB）。" };
  }
  if (!USERNAME_RE.test(username)) {
    return { error: "用户名须为 3~20 位，仅支持中文、字母、数字与下划线。" };
  }
  if (!UID_RE.test(userUid)) {
    return { error: "用户 ID 必须为严格的 11 位纯数字。" };
  }
  if (!EMAIL_RE.test(email)) {
    return { error: "请输入有效的电子邮箱地址。" };
  }
  if (password.length < 8) {
    return { error: "密码长度至少需要 8 位。" };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "服务端 Supabase 客户端初始化失败。" };

  // 先以服务端凭证上传头像，确保 auth.users 插入触发 handle_new_auth_user 时 avatar_url 已存在
  const uploaded = await uploadAvatarToBucket(avatar, "pending");
  if (uploaded.error || !uploaded.url) {
    return { error: uploaded.error ?? "头像上传失败。" };
  }

  const headerList = await headers();
  const origin = headerList.get("origin") ?? `https://${headerList.get("host") ?? "localhost:3000"}`;
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${origin}/auth/callback`,
      data: {
        username,
        user_uid: userUid,
        nickname: username,
        avatar_url: uploaded.url,
      },
    },
  });

  if (error) {
    return { error: `注册失败：${error.message}` };
  }
  if (!data.session) {
    return {
      success: "注册成功！请前往邮箱点击验证链接完成验证，然后登录。",
    };
  }
  redirect("/account");
}

export async function loginAction(formData: FormData): Promise<AuthActionResult> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase 环境变量尚未配置，不能登录。" };
  }
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = safeNextPath(formData.get("next") ? String(formData.get("next")) : null);

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "服务端 Supabase 客户端初始化失败。" };

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return { error: `登录失败：${error.message}` };
  }
  redirect(next);
}

export async function logoutAction() {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (supabase) await supabase.auth.signOut();
  }
  redirect("/");
}

export async function forgotPasswordAction(formData: FormData): Promise<AuthActionResult> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase 环境变量尚未配置，不能发送重置邮件。" };
  }
  const email = String(formData.get("email") ?? "").trim();
  if (!EMAIL_RE.test(email)) return { error: "请输入有效的电子邮箱地址。" };

  const headerList = await headers();
  const origin = headerList.get("origin") ?? `https://${headerList.get("host") ?? "localhost:3000"}`;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "服务端 Supabase 客户端初始化失败。" };

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/reset-password`,
  });
  if (error) return { error: `发送失败：${error.message}` };
  return { success: "若该邮箱已注册，密码重置链接已发送，请查收邮件。" };
}

export async function resetPasswordAction(formData: FormData): Promise<AuthActionResult> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase 环境变量尚未配置。" };
  }
  const password = String(formData.get("password") ?? "");
  if (password.length < 8) return { error: "新密码长度至少需要 8 位。" };

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "服务端 Supabase 客户端初始化失败。" };

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: `重设密码失败：${error.message}` };
  return { success: "密码已更新，请在下方登录。" };
}

export async function updateProfileAction(formData: FormData): Promise<AuthActionResult> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase 环境变量尚未配置。" };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "服务端 Supabase 客户端初始化失败。" };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "请先登录。" };

  const nickname = String(formData.get("nickname") ?? "").trim();
  const bio = String(formData.get("bio") ?? "").trim();
  if (nickname.length < 2 || nickname.length > 30) {
    return { error: "昵称须为 2~30 个字符。" };
  }
  if (bio.length > 300) {
    return { error: "个人简介不能超过 300 字。" };
  }

  let avatarUrl: string | undefined;
  const avatar = formData.get("avatar");
  if (avatar instanceof File && avatar.size > 0) {
    const uploaded = await uploadAvatarToBucket(avatar, user.id);
    if (uploaded.error || !uploaded.url) {
      return { error: uploaded.error ?? "头像上传失败。" };
    }
    avatarUrl = uploaded.url;
  }

  // 只更新非特权字段；role / status 由数据库触发器与 RLS 保护
  const { error } = await supabase
    .from("profiles")
    .update({
      nickname,
      bio,
      ...(avatarUrl ? { avatar_url: avatarUrl } : {}),
    })
    .eq("id", user.id);

  if (error) return { error: `资料保存失败：${error.message}` };
  return { success: "个人资料已保存。" };
}
