/**
 * 登记合规公开 RSS 来源（按 name 幂等，不覆盖已有配置）
 * 用法：node scripts/seed-sources.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = Object.fromEntries(
  fs
    .readFileSync(path.join(root, ".env.local"), "utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim() && !line.trim().startsWith("#") && line.includes("="))
    .map((line) => {
      const i = line.indexOf("=");
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
    }),
);
const url = env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "");
const key = env.SUPABASE_SERVICE_ROLE_KEY;
const headers = {
  apikey: key,
  Authorization: `Bearer ${key}`,
  "Content-Type": "application/json",
};

const cats = await (await fetch(`${url}/rest/v1/news_categories?select=id,slug`, { headers })).json();
const catId = (slug) => cats.find((c) => c.slug === slug)?.id ?? null;

const SOURCES = [
  { name: "少数派", source_type: "rss", endpoint_url: "https://sspai.com/feed", default_category_id: catId("tech"), credibility_score: 90, fetch_interval_minutes: 30 },
  { name: "爱范儿", source_type: "rss", endpoint_url: "https://www.ifanr.com/feed", default_category_id: catId("tech"), credibility_score: 88, fetch_interval_minutes: 30 },
  { name: "IT之家", source_type: "rss", endpoint_url: "https://www.ithome.com/rss/", default_category_id: catId("tech"), credibility_score: 85, fetch_interval_minutes: 30 },
  { name: "小众软件", source_type: "rss", endpoint_url: "https://www.appinn.com/feed/", default_category_id: catId("tech"), credibility_score: 82, fetch_interval_minutes: 60 },
  { name: "BBC 国际", source_type: "rss", endpoint_url: "https://feeds.bbci.co.uk/news/world/rss.xml", default_category_id: catId("world"), credibility_score: 95, fetch_interval_minutes: 30 },
  { name: "BBC 财经", source_type: "rss", endpoint_url: "https://feeds.bbci.co.uk/news/business/rss.xml", default_category_id: catId("finance"), credibility_score: 95, fetch_interval_minutes: 30 },
  { name: "BBC 文娱", source_type: "rss", endpoint_url: "https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml", default_category_id: catId("entertainment"), credibility_score: 92, fetch_interval_minutes: 60 },
  { name: "BBC 科学", source_type: "rss", endpoint_url: "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml", default_category_id: catId("science"), credibility_score: 95, fetch_interval_minutes: 60 },
];

const res = await fetch(`${url}/rest/v1/news_sources?on_conflict=name`, {
  method: "POST",
  headers: { ...headers, Prefer: "resolution=ignore-duplicates,return=representation" },
  body: JSON.stringify(
    SOURCES.map((s) => ({
      ...s,
      is_enabled: true,
      compliance_note: "仅限公开 RSS/官方授权 API",
      last_status: "idle",
    })),
  ),
});
const inserted = await res.json();
console.log("seed news_sources:", res.status, "inserted:", Array.isArray(inserted) ? inserted.length : inserted);
