"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSettingValue } from "@/lib/admin/types";
import { DEFAULT_RANKING_WEIGHTS, computeCompositeScore } from "@/lib/ranking";
import {
  createSupabaseServerClient,
  getProfile,
  getSupabaseAdminClient,
  isAdminProfile,
  isSupabaseConfigured,
  type NexusProfile,
} from "@/lib/supabase/server";

export interface AdminActionResult {
  ok: boolean;
  message?: string;
  error?: string;
}

export type AdminActionPayload =
  | {
      op: "article.create";
      title: string;
      summary: string;
      body: string;
      categoryId: string;
      originalUrl: string;
      isPinned: boolean;
      status: "draft" | "published";
    }
  | {
      op: "article.update";
      id: string;
      isPinned?: boolean;
      status?: "draft" | "published" | "hidden";
      pinPriority?: number;
    }
  | { op: "article.delete"; id: string }
  | {
      op: "source.create";
      name: string;
      sourceType: "rss" | "atom" | "api";
      endpointUrl: string;
      defaultCategoryId: string | null;
      credibilityScore: number;
      fetchIntervalMinutes: number;
      isEnabled: boolean;
    }
  | {
      op: "source.update";
      id: string;
      isEnabled?: boolean;
      credibilityScore?: number;
      fetchIntervalMinutes?: number;
      name?: string;
      endpointUrl?: string;
    }
  | { op: "source.delete"; id: string }
  | {
      op: "category.create";
      slug: string;
      name: string;
      description: string;
      weight: number;
      sortOrder: number;
      isEnabled: boolean;
    }
  | {
      op: "category.update";
      id: string;
      name?: string;
      description?: string;
      weight?: number;
      sortOrder?: number;
      isEnabled?: boolean;
    }
  | { op: "category.delete"; id: string }
  | {
      op: "setting.save";
      key: "ranking_weights" | "ingestion_control" | "site_identity" | "upload_policy";
      value: Record<string, unknown>;
    }
  | {
      op: "user.update";
      id: string;
      role?: "user" | "moderator" | "admin" | "super_admin";
      status?: "active" | "suspended" | "banned";
    }
  | {
      op: "file.review";
      id: string;
      reviewStatus: "approved" | "rejected" | "archived";
      reviewNote: string;
    }
  | { op: "file.delete"; id: string }
  | {
      op: "report.update";
      id: string;
      status: "reviewing" | "resolved" | "dismissed";
      resolutionNote: string;
    }
  | {
      op: "announcement.create";
      title: string;
      content: string;
      level: "info" | "warning" | "maintenance";
      isActive: boolean;
      startsAt?: string;
      endsAt: string | null;
    }
  | {
      op: "announcement.update";
      id: string;
      isActive?: boolean;
      title?: string;
      content?: string;
      level?: "info" | "warning" | "maintenance";
    }
  | { op: "announcement.delete"; id: string };

const ALLOWED_SETTING_KEYS = new Set([
  "ranking_weights",
  "ingestion_control",
  "site_identity",
  "upload_policy",
]);

function fail(error: string): AdminActionResult {
  return { ok: false, error };
}

function cleanText(value: unknown, max: number): string {
  return String(value ?? "").trim().slice(0, max);
}

function isValidHttpUrl(value: string): boolean {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function dbError(error: { message?: string } | null): string {
  if (!error) return "数据库操作失败。";
  if (error.message?.includes("news_articles_category_id_fkey")) {
    return "该分类下仍有关联新闻，无法删除；请先改派或删除相关新闻。";
  }
  if (error.message?.includes("duplicate key")) {
    return "唯一字段已存在，请更换后重试。";
  }
  return error.message ?? "数据库操作失败。";
}

async function writeAudit(
  supabase: SupabaseClient,
  actor: NexusProfile,
  action: string,
  targetType: string,
  targetId: string | null,
  metadata: Record<string, unknown> = {},
) {
  await supabase.from("audit_logs").insert({
    actor_id: actor.id,
    action,
    target_type: targetType,
    target_id: targetId,
    metadata,
  });
}

function refreshPublicPages(targetType: string) {
  revalidatePath("/admin");
  if (targetType === "news_article") {
    revalidatePath("/");
    revalidatePath("/news/[id]", "page");
  }
  if (targetType === "resource_file") {
    revalidatePath("/resources");
  }
}

/** 后台所有写操作的统一入口：服务端管理员二次校验 + RLS + 审计日志 */
export async function runAdminAction(payload: AdminActionPayload): Promise<AdminActionResult> {
  if (!isSupabaseConfigured()) return fail("Supabase 尚未配置。");
  const actor = await getProfile();
  if (!isAdminProfile(actor)) return fail("无管理员权限，操作已拒绝。");

  const supabase = await createSupabaseServerClient();
  if (!supabase || !actor) return fail("服务端 Supabase 客户端初始化失败。");

  // 分区处理各模块写操作
  switch (payload.op) {
    case "article.create": {
      const title = cleanText(payload.title, 200);
      const summary = cleanText(payload.summary, 1000);
      const body = cleanText(payload.body, 20000);
      const originalUrl = cleanText(payload.originalUrl, 1000) || null;
      if (title.length < 2) return fail("新闻标题至少 2 个字符。");
      if (summary.length < 2) return fail("新闻简介至少 2 个字符。");
      if (originalUrl && !isValidHttpUrl(originalUrl)) return fail("原文链接必须是 http(s) 地址。");

      const { data: cat } = await supabase
        .from("news_categories")
        .select("id, slug, weight")
        .eq("id", payload.categoryId)
        .maybeSingle();
      if (!cat) return fail("所选新闻分类不存在。");

      const { data: settingsRows } = await supabase.from("site_settings").select("*");
      const weights = getSettingValue(
        (settingsRows ?? []) as { key: string; value: Record<string, unknown> }[],
        "ranking_weights",
        DEFAULT_RANKING_WEIGHTS,
      );
      const pinPriority = payload.isPinned ? 10 : 0;
      const compositeScore = computeCompositeScore(
        {
          categoryWeight: Number(cat.weight),
          credibilityScore: 100,
          ageHours: 0,
          heatScore: 50,
          isPinned: payload.isPinned,
          pinPriority,
        },
        weights,
      );

      const { error } = await supabase.from("news_articles").insert({
        category_id: cat.id,
        url_hash: `admin-manual:${crypto.randomUUID()}`,
        title,
        summary,
        body_content: body,
        summary_type: "source",
        origin_type: "admin_manual",
        author_id: actor.id,
        original_url: originalUrl,
        cover_url: `/covers/${cat.slug}.svg`,
        published_at: new Date().toISOString(),
        heat_score: 50,
        composite_score: compositeScore,
        is_pinned: payload.isPinned,
        pin_priority: pinPriority,
        status: payload.status,
      });
      if (error) return fail(dbError(error));
      await writeAudit(supabase, actor, "article.create", "news_article", null, {
        title,
        status: payload.status,
        isPinned: payload.isPinned,
      });
      refreshPublicPages("news_article");
      return { ok: true, message: payload.status === "published" ? "新闻已发布到站内。" : "草稿已保存。" };
    }

    case "article.update": {
      const patch: Record<string, unknown> = {};
      if (typeof payload.isPinned === "boolean") {
        patch.is_pinned = payload.isPinned;
        patch.pin_priority = payload.isPinned ? 10 : 0;
      }
      if (payload.status) patch.status = payload.status;
      if (typeof payload.pinPriority === "number") patch.pin_priority = payload.pinPriority;
      if (Object.keys(patch).length === 0) return fail("没有需要更新的字段。");
      const { error } = await supabase.from("news_articles").update(patch).eq("id", payload.id);
      if (error) return fail(dbError(error));
      await writeAudit(supabase, actor, "article.update", "news_article", payload.id, patch);
      refreshPublicPages("news_article");
      return { ok: true, message: "新闻状态已更新。" };
    }

    case "article.delete": {
      const { error } = await supabase.from("news_articles").delete().eq("id", payload.id);
      if (error) return fail(dbError(error));
      await writeAudit(supabase, actor, "article.delete", "news_article", payload.id);
      refreshPublicPages("news_article");
      return { ok: true, message: "新闻已删除。" };
    }

    case "source.create": {
      const name = cleanText(payload.name, 120);
      const endpointUrl = cleanText(payload.endpointUrl, 500);
      if (!name || !endpointUrl || !isValidHttpUrl(endpointUrl)) {
        return fail("请填写来源名称与有效的 http(s) 地址。");
      }
      const { error } = await supabase.from("news_sources").insert({
        name,
        source_type: payload.sourceType,
        endpoint_url: endpointUrl,
        default_category_id: payload.defaultCategoryId || null,
        credibility_score: Math.max(0, Math.min(100, Number(payload.credibilityScore) || 70)),
        fetch_interval_minutes: Math.max(5, Math.min(1440, Number(payload.fetchIntervalMinutes) || 30)),
        is_enabled: payload.isEnabled,
        compliance_note: "仅限公开 RSS/官方授权 API",
        last_status: payload.isEnabled ? "idle" : "paused",
      });
      if (error) return fail(dbError(error));
      await writeAudit(supabase, actor, "source.create", "news_source", null, { name });
      refreshPublicPages("news_source");
      return { ok: true, message: "新闻来源已创建。" };
    }

    case "source.update": {
      const patch: Record<string, unknown> = {};
      if (typeof payload.isEnabled === "boolean") {
        patch.is_enabled = payload.isEnabled;
        patch.last_status = payload.isEnabled ? "idle" : "paused";
      }
      if (typeof payload.credibilityScore === "number") {
        patch.credibility_score = Math.max(0, Math.min(100, payload.credibilityScore));
      }
      if (typeof payload.fetchIntervalMinutes === "number") {
        patch.fetch_interval_minutes = Math.max(5, Math.min(1440, Math.round(payload.fetchIntervalMinutes)));
      }
      if (payload.name) patch.name = cleanText(payload.name, 120);
      if (payload.endpointUrl) {
        if (!isValidHttpUrl(payload.endpointUrl)) return fail("地址必须是 http(s) 格式。");
        patch.endpoint_url = cleanText(payload.endpointUrl, 500);
      }
      if (Object.keys(patch).length === 0) return fail("没有需要更新的字段。");
      const { error } = await supabase.from("news_sources").update(patch).eq("id", payload.id);
      if (error) return fail(dbError(error));
      await writeAudit(supabase, actor, "source.update", "news_source", payload.id, patch);
      refreshPublicPages("news_source");
      return { ok: true, message: "新闻来源已更新。" };
    }

    case "source.delete": {
      const { error } = await supabase.from("news_sources").delete().eq("id", payload.id);
      if (error) return fail(dbError(error));
      await writeAudit(supabase, actor, "source.delete", "news_source", payload.id);
      refreshPublicPages("news_source");
      return { ok: true, message: "新闻来源已删除。" };
    }

    case "category.create": {
      const slug = cleanText(payload.slug, 60).toLowerCase();
      const name = cleanText(payload.name, 60);
      if (!/^[a-z0-9-]+$/.test(slug)) return fail("分类 slug 仅支持小写字母、数字与连字符。");
      if (!name) return fail("请填写分类名称。");
      const { error } = await supabase.from("news_categories").insert({
        slug,
        name,
        description: cleanText(payload.description, 300),
        weight: Math.max(0, Math.min(10, Number(payload.weight) || 1)),
        sort_order: Math.round(Number(payload.sortOrder) || 100),
        is_enabled: payload.isEnabled,
      });
      if (error) return fail(dbError(error));
      await writeAudit(supabase, actor, "category.create", "news_category", null, { slug, name });
      refreshPublicPages("news_category");
      return { ok: true, message: "新闻分类已创建。" };
    }

    case "category.update": {
      const patch: Record<string, unknown> = {};
      if (payload.name !== undefined) patch.name = cleanText(payload.name, 60);
      if (payload.description !== undefined) patch.description = cleanText(payload.description, 300);
      if (typeof payload.weight === "number") {
        patch.weight = Math.max(0, Math.min(10, payload.weight));
      }
      if (typeof payload.sortOrder === "number") patch.sort_order = Math.round(payload.sortOrder);
      if (typeof payload.isEnabled === "boolean") patch.is_enabled = payload.isEnabled;
      if (Object.keys(patch).length === 0) return fail("没有需要更新的字段。");
      const { error } = await supabase.from("news_categories").update(patch).eq("id", payload.id);
      if (error) return fail(dbError(error));
      await writeAudit(supabase, actor, "category.update", "news_category", payload.id, patch);
      refreshPublicPages("news_category");
      return { ok: true, message: "新闻分类已更新。" };
    }

    case "category.delete": {
      const { error } = await supabase.from("news_categories").delete().eq("id", payload.id);
      if (error) return fail(dbError(error));
      await writeAudit(supabase, actor, "category.delete", "news_category", payload.id);
      refreshPublicPages("news_category");
      return { ok: true, message: "新闻分类已删除。" };
    }

    case "setting.save": {
      if (!ALLOWED_SETTING_KEYS.has(payload.key)) return fail("不允许修改该设置项。");
      const value = { ...payload.value };
      if (payload.key === "ingestion_control") {
        value.summaryMode = "rss_only"; // 需求锁定：仅原始 RSS 摘要
      }
      const { error } = await supabase.from("site_settings").upsert(
        { key: payload.key, value, updated_by: actor.id, updated_at: new Date().toISOString() },
        { onConflict: "key" },
      );
      if (error) return fail(dbError(error));
      await writeAudit(supabase, actor, "setting.save", "site_setting", payload.key, { value });
      refreshPublicPages("site_setting");
      return { ok: true, message: "站点设置已保存到数据库。" };
    }

    case "user.update": {
      const patch: Record<string, unknown> = {};
      if (payload.role) patch.role = payload.role;
      if (payload.status) patch.status = payload.status;
      if (Object.keys(patch).length === 0) return fail("没有需要更新的字段。");
      if (payload.id === actor.id && payload.status && payload.status !== "active") {
        return fail("不能停用或封禁当前登录的管理员账号。");
      }
      if (actor.role !== "super_admin") {
        if (payload.role === "super_admin") return fail("仅超级管理员可授予 super_admin 角色。");
        const { data: target } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", payload.id)
          .maybeSingle();
        if (target?.role === "super_admin") return fail("仅超级管理员可修改 super_admin 账号。");
      }
      const { error } = await supabase.from("profiles").update(patch).eq("id", payload.id);
      if (error) return fail(dbError(error));
      await writeAudit(supabase, actor, "user.update", "profile", payload.id, patch);
      refreshPublicPages("profile");
      return { ok: true, message: "用户资料与权限已更新。" };
    }

    case "file.review": {
      const { error } = await supabase
        .from("resource_files")
        .update({
          review_status: payload.reviewStatus,
          review_note: cleanText(payload.reviewNote, 500) || null,
          reviewed_by: actor.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", payload.id);
      if (error) return fail(dbError(error));
      const admin = getSupabaseAdminClient();
      if (admin) {
        const { data: fileRow } = await admin
          .from("resource_files")
          .select("title, uploader_id")
          .eq("id", payload.id)
          .maybeSingle();
        if (fileRow?.uploader_id) {
          await admin.from("notifications").insert({
            user_id: fileRow.uploader_id,
            type: "review",
            title: `文件审核结果：${payload.reviewStatus}`,
            content: `《${fileRow.title}》审核状态已更新${payload.reviewNote ? `，备注：${cleanText(payload.reviewNote, 300)}` : ""}。`,
            link_url: "/account",
          });
        }
      }
      await writeAudit(supabase, actor, "file.review", "resource_file", payload.id, {
        reviewStatus: payload.reviewStatus,
      });
      refreshPublicPages("resource_file");
      return { ok: true, message: "文件审核结果已保存，并通知上传者。" };
    }

    case "file.delete": {
      const { error } = await supabase.from("resource_files").delete().eq("id", payload.id);
      if (error) return fail(dbError(error));
      await writeAudit(supabase, actor, "file.delete", "resource_file", payload.id);
      refreshPublicPages("resource_file");
      return { ok: true, message: "文件记录已删除（R2 对象清理将在阶段 5 接入）。" };
    }

    case "report.update": {
      const { error } = await supabase
        .from("chat_reports")
        .update({
          status: payload.status,
          resolution_note: cleanText(payload.resolutionNote, 500) || null,
          handled_by: actor.id,
        })
        .eq("id", payload.id);
      if (error) return fail(dbError(error));
      await writeAudit(supabase, actor, "report.update", "chat_report", payload.id, {
        status: payload.status,
      });
      refreshPublicPages("chat_report");
      return { ok: true, message: "举报处置已记录。" };
    }

    case "announcement.create": {
      const title = cleanText(payload.title, 150);
      const content = cleanText(payload.content, 2000);
      if (!title || !content) return fail("请填写公告标题与内容。");
      const { error } = await supabase.from("announcements").insert({
        title,
        content,
        level: payload.level,
        is_active: payload.isActive,
        starts_at: payload.startsAt || new Date().toISOString(),
        ends_at: payload.endsAt || null,
        created_by: actor.id,
      });
      if (error) return fail(dbError(error));
      await writeAudit(supabase, actor, "announcement.create", "announcement", null, { title });
      refreshPublicPages("announcement");
      return { ok: true, message: "网站公告已创建。" };
    }

    case "announcement.update": {
      const patch: Record<string, unknown> = {};
      if (typeof payload.isActive === "boolean") patch.is_active = payload.isActive;
      if (payload.title !== undefined) patch.title = cleanText(payload.title, 150);
      if (payload.content !== undefined) patch.content = cleanText(payload.content, 2000);
      if (payload.level) patch.level = payload.level;
      if (Object.keys(patch).length === 0) return fail("没有需要更新的字段。");
      const { error } = await supabase.from("announcements").update(patch).eq("id", payload.id);
      if (error) return fail(dbError(error));
      await writeAudit(supabase, actor, "announcement.update", "announcement", payload.id, patch);
      refreshPublicPages("announcement");
      return { ok: true, message: "网站公告已更新。" };
    }

    case "announcement.delete": {
      const { error } = await supabase.from("announcements").delete().eq("id", payload.id);
      if (error) return fail(dbError(error));
      await writeAudit(supabase, actor, "announcement.delete", "announcement", payload.id);
      refreshPublicPages("announcement");
      return { ok: true, message: "网站公告已删除。" };
    }
  }
}
