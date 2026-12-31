import "server-only";

import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { cookies } from "next/headers";

export interface NexusProfile {
  id: string;
  email: string | null;
  username: string;
  user_uid: string;
  nickname: string;
  avatar_url: string;
  bio: string;
  role: "user" | "moderator" | "admin" | "super_admin";
  status: "active" | "suspended" | "banned";
  created_at: string;
  updated_at: string;
}

export function isSupabaseConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

/** 使用请求 Cookie 的常规服务端客户端，全部查询受 PostgreSQL RLS 约束 */
export async function createSupabaseServerClient(): Promise<SupabaseClient | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  const cookieStore = await cookies();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Component 中无法写 Cookie，会话刷新由 middleware 负责
        }
      },
    },
  });
}

/** 高权限服务端客户端：仅允许在受信任的服务端 API / 管理操作中使用，绝不可导入客户端组件 */
export function getSupabaseAdminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) return null;
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function getCurrentUser(): Promise<User | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
}

export async function getProfile(): Promise<NexusProfile | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();
  return (data as NexusProfile | null) ?? null;
}

export function isAdminProfile(profile: NexusProfile | null): boolean {
  return Boolean(
    profile &&
      (profile.role === "admin" || profile.role === "super_admin") &&
      profile.status === "active",
  );
}

export function getServerServiceStatus() {
  return [
    {
      key: "supabase",
      label: "数据库与身份验证",
      provider: "Supabase PostgreSQL / Auth",
      configured: isSupabaseConfigured(),
      note: isSupabaseConfigured()
        ? "已配置公开环境变量；邮箱注册/登录/找回密码已接入"
        : "未配置 .env.local 密钥，当前处于 UI 设计评审阶段",
    },
    {
      key: "r2",
      label: "私有文件对象存储",
      provider: "Cloudflare R2",
      configured: Boolean(process.env.R2_ACCESS_KEY_ID && process.env.R2_BUCKET_NAME),
      note: "文件上传/授权下载将在阶段 5 接入",
    },
    {
      key: "workers",
      label: "定时 RSS / API 采集",
      provider: "Cloudflare Workers Cron",
      configured: Boolean(process.env.COLLECTOR_INTERNAL_SECRET),
      note: "阶段 4 采集模式：仅使用原始 RSS 摘要（不调用 AI API）",
    },
    {
      key: "ai",
      label: "AI 新闻辅助摘要",
      provider: "可插拔 AI API（预留未启用）",
      configured: Boolean(process.env.AI_SUMMARY_API_KEY),
      note: "当前按需求仅使用原始 RSS 摘要",
    },
  ];
}
