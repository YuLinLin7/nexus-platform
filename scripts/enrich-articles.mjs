/**
 * 回填新闻封面图与正文：从原文页面提取 og:image / 正文段落。
 * 仅补充真实存在的内容，不编造正文；失败条目保留原值。
 * 用法：node scripts/enrich-articles.mjs [--limit N]
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = path.resolve(import.meta.dirname, "..");
const envText = fs.readFileSync(path.join(root, ".env.local"), "utf8");
const get = (key) => {
  const m = envText.match(new RegExp(`^${key}=(.*)$`, "m"));
  return m ? m[1].trim() : "";
};
const SUPABASE_URL = get("NEXT_PUBLIC_SUPABASE_URL");
const SERVICE_KEY = get("SUPABASE_SERVICE_ROLE_KEY");
if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error("缺少 SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const headers = {
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
  "Content-Type": "application/json",
};
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

function decodeEntities(input) {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)));
}

function stripHtml(raw) {
  return decodeEntities(
    raw.replace(/<[^>]+>/g, " "),
  ).replace(/\s+/g, " ").trim();
}

function absoluteUrl(raw, base) {
  try {
    const u = new URL(raw.trim(), base);
    if (u.protocol !== "http:" && u.protocol !== "https:") return "";
    return u.toString();
  } catch {
    return "";
  }
}

function fetchPage(url) {
  const r = spawnSync(
    "curl",
    ["-fsSL", "--max-time", "16", "-A", UA, url],
    { encoding: "utf8", maxBuffer: 12 * 1024 * 1024, timeout: 20000 },
  );
  if (r.status !== 0) return null;
  return r.stdout || "";
}

function extractImage(html, baseUrl) {
  const patterns = [
    /<meta[^>]+property=["']og:image(?::url)?["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::url)?["']/i,
    /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image["']/i,
    /"image"\s*:\s*"(https?:\/\/[^"]+\.(?:jpg|jpeg|png|webp)[^"]*)"/i,
    /<img\b[^>]*data-original=["'](https?:\/\/[^"']+\.(?:jpg|jpeg|png|webp)[^"']*)["']/i,
    /<img\b[^>]*src=["'](https?:\/\/[^"']+\.(?:jpg|jpeg|png|webp)[^"']*)["']/i,
  ];
  const candidates = [];
  for (const re of patterns) {
    for (const m of html.matchAll(new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`))) {
      const abs = absoluteUrl(decodeEntities(m[1]), baseUrl);
      if (abs && !/\/t\.png/i.test(abs)) candidates.push(abs);
    }
  }
  // 优先 jpg/webp，避免 IT之家等站点动辄数 MB 的 PNG 拖慢首屏
  const rank = (u) => (/\.(jpe?g|webp)(\?|$)/i.test(u) ? 0 : 1);
  candidates.sort((a, b) => rank(a) - rank(b));
  return candidates[0] || "";
}

function extractBody(html) {
  const article =
    html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1] ||
    html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ||
    "";
  const scope = article.length > 200 ? article : html;
  const cleaned = scope
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<(nav|header|footer|aside|form|figure|figcaption|iframe)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");
  const paragraphs = [...cleaned.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => stripHtml(m[1]))
    .filter((line) => line.length >= 24 && !/cookie|订阅|登录|注册|版权所有|相关阅读/i.test(line));
  const unique = [];
  for (const line of paragraphs) {
    if (!unique.some((prev) => prev.includes(line) || line.includes(prev))) {
      unique.push(line);
    }
  }
  return unique.join("\n").slice(0, 8000);
}

async function main() {
  const list = await fetch(
    `${SUPABASE_URL}/rest/v1/news_articles?select=id,title,cover_url,body_content,original_url&status=eq.published&order=published_at.desc&limit=500`,
    { headers },
  ).then((r) => r.json());
  if (!Array.isArray(list)) {
    console.error("读取文章失败", list);
    process.exit(1);
  }
  const limitArg = process.argv.indexOf("--limit");
  const limit = limitArg >= 0 ? Number(process.argv[limitArg + 1]) : list.length;
  const targets = list
    .filter((x) => x.original_url && (x.cover_url.startsWith("/covers/") || !x.body_content))
    .slice(0, limit);
  console.log("待补全", targets.length, "总文章", list.length);

  let images = 0;
  let bodies = 0;
  const queue = [...targets];
  const workers = Array.from({ length: 5 }, async () => {
    while (queue.length) {
      const row = queue.shift();
      if (!row) break;
      try {
        const html = fetchPage(row.original_url);
        if (!html) continue;
        const patch = {};
        if (row.cover_url.startsWith("/covers/")) {
          const img = extractImage(html, row.original_url);
          if (img) patch.cover_url = img;
        }
        if (!row.body_content) {
          const body = extractBody(html);
          if (body.length >= 80) patch.body_content = body;
        }
        if (Object.keys(patch).length === 0) continue;
        const r = await fetch(
          `${SUPABASE_URL}/rest/v1/news_articles?id=eq.${row.id}`,
          { method: "PATCH", headers, body: JSON.stringify(patch) },
        );
        if (r.ok) {
          if (patch.cover_url) images++;
          if (patch.body_content) bodies++;
        }
      } catch (err) {
        console.error("失败", row.id, err.message);
      }
    }
  });
  await Promise.all(workers);
  console.log("补全完成：图片", images, "正文", bodies);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
