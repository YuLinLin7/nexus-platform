import { redirect } from "next/navigation";
import { AdminDashboardView } from "@/components/admin/AdminDashboardView";
import { getProfile, isAdminProfile, isSupabaseConfigured } from "@/lib/supabase/server";

export default async function AdminPage() {
  // 接入 Supabase 后，普通用户不得访问管理后台（middleware 与服务端 Layout 双重校验）
  if (isSupabaseConfigured()) {
    const profile = await getProfile();
    if (!isAdminProfile(profile)) {
      redirect("/");
    }
  }
  return <AdminDashboardView />;
}
