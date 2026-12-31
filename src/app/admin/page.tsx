import { redirect } from "next/navigation";
import { AdminDashboardView } from "@/components/admin/AdminDashboardView";
import { getAdminSnapshot, EMPTY_ADMIN_SNAPSHOT } from "@/lib/admin/query";
import { getProfile, isAdminProfile, isSupabaseConfigured } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  // middleware 与服务端双重校验：普通用户不得访问管理后台
  let profile = null;
  if (isSupabaseConfigured()) {
    profile = await getProfile();
    if (!isAdminProfile(profile)) {
      redirect("/");
    }
  }

  const snapshot = isSupabaseConfigured() ? await getAdminSnapshot() : EMPTY_ADMIN_SNAPSHOT;
  const admin = {
    id: profile?.id ?? "",
    email: profile?.email ?? null,
    nickname: profile?.nickname ?? "站长",
    role: profile?.role ?? "super_admin",
    avatar_url: profile?.avatar_url ?? "",
  };

  return <AdminDashboardView snapshot={snapshot} admin={admin} />;
}
