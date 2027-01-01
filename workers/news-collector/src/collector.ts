/**
 * NEXUS 新闻采集核心（Cloudflare Workers / Node 22+ 通用）
 * 原则：仅合规公开 RSS 2.0 / Atom；只保留原始 RSS 摘要（rss_only），不调用 AI、不编造正文。
 */
import { XMLParser } from "fast-xml-parser";

export interface CollectorEnv {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  COLLECTOR_INTERNAL_SECRET?: string;
  MAX_ARTICLES_PER_SOURCE?: string;
}

export interface CollectOptions {
  force?: boolean; // 忽略 fetch_interval_minutes
  sourceId?: string; // 仅采集指定来源
  dryRun?: boolean; // 仅解析不写库
}

export interface SourceRow {
  id: string;
  name: string;
  source_type: "rss" | "atom" | "api";
  endpoint_url: string;
  default_category_id: string | null;
  credibility_score: number;
  fetch_interval_minutes: number;
  is_enabled: boolean;
  last_fetched_at: string | null;
  last_status: string;
}

export interface CategoryRow {
  id: string;
  slug: string;
  name: string;
  weight: number;
}

export interface SettingRow {
  key: string;
  value: Record<string, unknown>;
}

export interface ParsedItem {
  title: string;
  link: string;
  summary: string;
  body: string;
  publishedAt: string;
  coverUrl?: string;
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  trimValues: true,
  processEntities: true,
  parseTagValue: false,
  isArray: (name) => ["item", "entry", "link", "category"].includes(name),
});

function asArray<T>(value: T | T[] | undefined | null): T[] {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

function textOf(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return String(obj["#text"] ?? obj["__cdata"] ?? "");
  }
  return "";
}

function decodeEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)));
}

export function stripHtml(raw: string, maxLen = 6000): string {
  return decodeEntities(
    raw
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

/** 规范化链接：去追踪参数 / 锚点 / 末尾斜杠，保留原始地址用于展示 */
export function normalizeUrl(raw: string): string | null {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    url.hash = "";
    url.hostname = url.hostname.toLowerCase();
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|mc_cid|mc_eid|ref$)/i.test(key)) url.searchParams.delete(key);
    }
    url.searchParams.sort();
    if (url.pathname.length > 1 && url.pathname.endsWith("/")) {
      url.pathname = url.pathname.replace(/\/+$/, "");
    }
    return url.toString();
  } catch {
    return null;
  }
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function pickLink(entry: Record<string, unknown>): string {
  const links = asArray<unknown>(entry.link);
  for (const item of links) {
    if (typeof item === "string" && item.trim()) return item.trim();
    if (item && typeof item === "object") {
      const attrs = item as Record<string, unknown>;
      const href = attrs["@_href"];
      const rel = String(attrs["@_rel"] ?? "");
      if (typeof href === "string" && href.trim() && rel !== "self") return href.trim();
    }
  }
  return textOf(entry.link);
}

function pickDate(entry: Record<string, unknown>): string {
  const raw =
    textOf(entry.pubDate) ||
    textOf(entry.published) ||
    textOf(entry.updated) ||
    textOf(entry["dc:date"]);
  const ts = raw ? Date.parse(raw) : NaN;
  return Number.isFinite(ts) ? new Date(ts).toISOString() : new Date().toISOString();
}

/** 从 RSS 条目自带字段提取图片，不产生额外子请求 */
function pickImage(entry: Record<string, unknown>, rawSummary: string, rawBody: string): string {
  const media = asArray<unknown>(entry["media:content"] ?? entry["media:thumbnail"] ?? entry.enclosure);
  for (const item of media) {
    if (item && typeof item === "object") {
      const attrs = item as Record<string, unknown>;
      const type = String(attrs["@_type"] ?? "");
      const url = String(attrs["@_url"] ?? attrs["@_src"] ?? "");
      if (url && (!type || type.startsWith("image/"))) return url.trim();
    }
  }
  const haystack = `${rawBody} ${rawSummary}`;
  const img = haystack.match(
    /<img\b[^>]*?(?:data-original|src)=["'](https?:\/\/[^"']+\.(?:jpe?g|png|webp)[^"']*)["']/i,
  );
  return img ? decodeEntities(img[1]) : "";
}

/** 解析 RSS 2.0 / Atom，返回原始标题、链接、摘要与可选正文 */
export function parseFeed(xml: string): ParsedItem[] {
  const doc = parser.parse(xml) as Record<string, unknown>;
  const rss = doc.rss as Record<string, unknown> | undefined;
  const channel = rss?.channel as Record<string, unknown> | undefined;
  const feed = doc.feed as Record<string, unknown> | undefined;
  const entries = channel
    ? asArray<Record<string, unknown>>(channel.item as Record<string, unknown> | Record<string, unknown>[])
    : asArray<Record<string, unknown>>(feed?.entry as Record<string, unknown> | Record<string, unknown>[]);

  const out: ParsedItem[] = [];
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") continue;
    const title = stripHtml(textOf(entry.title), 200);
    const link = pickLink(entry);
    if (!title || !link) continue;
    const rawSummary =
      textOf(entry.description) ||
      textOf(entry.summary) ||
      textOf(entry["dc:description"]) ||
      "";
    const rawBody =
      textOf(entry["content:encoded"]) ||
      textOf(entry.content) ||
      "";
    out.push({
      title,
      link,
      summary: stripHtml(rawSummary || rawBody, 600),
      body: stripHtml(rawBody, 6000),
      publishedAt: pickDate(entry),
      coverUrl: pickImage(entry, rawSummary, rawBody),
    });
  }
  return out;
}

const KEYWORD_RULES: { slug: string; words: string[] }[] = [
  { slug: "tech", words: ["AI", "芯片", "软件", "手机", "科技", "互联网", "开源", "电脑", "iPhone", "Android", "技术", "tech", "software", "AI ", "chip"] },
  { slug: "finance", words: ["财经", "经济", "股市", "金融", "市场", "央行", "收购", "融资", "business", "market", "economy", "finance", "bank"] },
  { slug: "world", words: ["国际", "外交", "联合国", "战争", "总统", "world", "global", "UN ", "Europe", "White House"] },
  { slug: "science", words: ["科学", "航天", "研究", "气候", "环境", "science", "space", "climate", "research"] },
  { slug: "entertainment", words: ["电影", "剧集", "音乐", "娱乐", "明星", "entertainment", "film", "music", "arts"] },
  { slug: "gaming", words: ["游戏", "主机", "电竞", "Steam", "gaming", "game"] },
  { slug: "society", words: ["社会", "民生", "教育", "医疗", "城市", "police", "health", "education"] },
];

export function inferCategoryId(
  title: string,
  summary: string,
  defaultCategoryId: string | null,
  categories: CategoryRow[],
): string {
  const text = `${title} ${summary}`.toLowerCase();
  for (const rule of KEYWORD_RULES) {
    if (rule.words.some((w) => text.includes(w.toLowerCase()))) {
      const hit = categories.find((c) => c.slug === rule.slug);
      if (hit) return hit.id;
    }
  }
  if (defaultCategoryId && categories.some((c) => c.id === defaultCategoryId)) {
    return defaultCategoryId;
  }
  return categories.find((c) => c.slug === "other")?.id ?? categories[0]?.id ?? "";
}

/** 与 src/lib/ranking.ts 保持一致的打分公式 */
export function computeScore(
  categoryWeight: number,
  credibilityScore: number,
  ageHours: number,
  heatScore: number,
  halfLifeHours: number,
  weights: {
    categoryWeight: number;
    credibilityWeight: number;
    freshnessWeight: number;
    heatWeight: number;
  },
): number {
  const normalizedCategory = Math.min(100, Math.max(0, categoryWeight * 50));
  const lambda = Math.LN2 / Math.max(1, halfLifeHours);
  const freshness = Math.exp(-lambda * Math.max(0, ageHours)) * 100;
  const credibility = Math.min(100, Math.max(0, credibilityScore));
  const heat = Math.min(100, Math.max(0, heatScore));
  const base =
    normalizedCategory * weights.categoryWeight +
    credibility * weights.credibilityWeight +
    freshness * weights.freshnessWeight +
    heat * weights.heatWeight;
  return Number(base.toFixed(2));
}

async function supabaseFetch(
  env: CollectorEnv,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const url = `${env.SUPABASE_URL.replace(/\/$/, "")}${path}`;
  return fetch(url, {
    ...init,
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
}

async function fetchWithRetry(url: string, attempts: number): Promise<Response> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "NEXUS-RSS-Collector/1.0 (+public-feeds-only)" },
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res;
    } catch (err) {
      lastError = err;
      if (i < attempts - 1) {
        await new Promise((r) => setTimeout(r, 500 * 2 ** i));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

export interface CollectionResult {
  skipped?: boolean;
  reason?: string;
  sourcesChecked: number;
  sourcesSucceeded: number;
  sourcesFailed: number;
  fetched: number;
  inserted: number;
  deduplicated: number;
  details: { source: string; status: string; fetched: number; inserted: number; error?: string }[];
}

export async function runCollection(
  env: CollectorEnv,
  options: CollectOptions = {},
): Promise<CollectionResult> {
  const result: CollectionResult = {
    sourcesChecked: 0,
    sourcesSucceeded: 0,
    sourcesFailed: 0,
    fetched: 0,
    inserted: 0,
    deduplicated: 0,
    details: [],
  };
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("缺少 SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY");
  }

  const settingsRes = await supabaseFetch(env, "/rest/v1/site_settings?select=key,value");
  if (!settingsRes.ok) throw new Error(`读取 site_settings 失败：HTTP ${settingsRes.status}`);
  const settings = (await settingsRes.json()) as SettingRow[];
  const ingestion = settings.find((s) => s.key === "ingestion_control")?.value ?? {};
  if (ingestion.globalPaused === true && !options.force) {
    return { ...result, skipped: true, reason: "ingestion_control.globalPaused=true" };
  }
  const maxRetries = Math.max(1, Math.min(5, Number(ingestion.maxRetries ?? 3)));
  const defaultInterval = Math.max(5, Number(ingestion.defaultIntervalMinutes ?? 30));
  const ranking = settings.find((s) => s.key === "ranking_weights")?.value ?? {};
  const weights = {
    categoryWeight: Number(ranking.categoryWeight ?? 0.25),
    credibilityWeight: Number(ranking.credibilityWeight ?? 0.25),
    freshnessWeight: Number(ranking.freshnessWeight ?? 0.3),
    heatWeight: Number(ranking.heatWeight ?? 0.2),
  };
  const halfLifeHours = Number(ranking.halfLifeHours ?? 24);

  const [sourcesRes, catsRes] = await Promise.all([
    supabaseFetch(env, "/rest/v1/news_sources?select=*&is_enabled=eq.true"),
    supabaseFetch(env, "/rest/v1/news_categories?select=id,slug,name,weight"),
  ]);
  if (!sourcesRes.ok || !catsRes.ok) {
    throw new Error(`读取来源/分类失败：${sourcesRes.status}/${catsRes.status}`);
  }
  const sources = (await sourcesRes.json()) as SourceRow[];
  const categories = (await catsRes.json()) as CategoryRow[];
  const maxPerSource = Math.max(1, Math.min(50, Number(env.MAX_ARTICLES_PER_SOURCE ?? 15)));
  const now = Date.now();

  for (const source of sources) {
    if (options.sourceId && source.id !== options.sourceId) continue;
    const interval = Math.max(5, Number(source.fetch_interval_minutes ?? defaultInterval));
    if (!options.force && source.last_fetched_at) {
      const elapsedMin = (now - Date.parse(source.last_fetched_at)) / 60000;
      if (elapsedMin < interval) continue;
    }
    result.sourcesChecked++;

    const jobRes = await supabaseFetch(env, "/rest/v1/ingestion_jobs", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        source_id: source.id,
        status: "running",
        started_at: new Date().toISOString(),
      }),
    });
    const job = ((await jobRes.json()) as { id?: string }[])[0];

    try {
      const res = await fetchWithRetry(source.endpoint_url, maxRetries);
      const xml = await res.text();
      const items = parseFeed(xml).slice(0, maxPerSource);
      let inserted = 0;
      let deduplicated = 0;
      const rows: Record<string, unknown>[] = [];

      for (const item of items) {
        const normalized = normalizeUrl(item.link);
        if (!normalized) continue;
        const urlHash = await sha256Hex(normalized);
        const categoryId = inferCategoryId(
          item.title,
          item.summary,
          source.default_category_id,
          categories,
        );
        const cat = categories.find((c) => c.id === categoryId);
        const credibility = Number(source.credibility_score ?? 70);
        const ageHours = Math.max(0, (now - Date.parse(item.publishedAt)) / 3600000);
        const compositeScore = computeScore(
          Number(cat?.weight ?? 1),
          credibility,
          ageHours,
          0,
          halfLifeHours,
          weights,
        );
        const row = {
          source_id: source.id,
          category_id: categoryId,
          url_hash: urlHash,
          title: item.title,
          summary: item.summary || item.title,
          body_content: item.body,
          summary_type: "source",
          origin_type: source.source_type === "api" ? "api" : "rss",
          original_url: item.link,
          cover_url: item.coverUrl || (cat ? `/covers/${cat.slug}.svg` : "/covers/other.svg"),
          published_at: item.publishedAt,
          heat_score: 0,
          composite_score: compositeScore,
          is_pinned: false,
          pin_priority: 0,
          status: "published",
        };

        rows.push(row);
      }

      // 批量 upsert：Workers Free 每次调用仅允许 50 次子请求，逐条写会超限
      if (options.dryRun) {
        deduplicated = rows.length;
      } else if (rows.length > 0) {
        const ins = await supabaseFetch(
          env,
          "/rest/v1/news_articles?on_conflict=url_hash",
          {
            method: "POST",
            headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
            body: JSON.stringify(rows),
          },
        );
        if (!ins.ok) {
          const msg = await ins.text();
          throw new Error(`写入新闻失败 HTTP ${ins.status}: ${msg.slice(0, 200)}`);
        }
        const insertedRows = (await ins.json()) as unknown[];
        inserted = insertedRows.length;
        deduplicated = rows.length - inserted;
      }

      result.fetched += items.length;
      result.inserted += inserted;
      result.deduplicated += deduplicated;
      result.sourcesSucceeded++;
      result.details.push({ source: source.name, status: "ok", fetched: items.length, inserted });

      if (!options.dryRun) {
        await supabaseFetch(env, `/rest/v1/ingestion_jobs?id=eq.${job.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            status: "success",
            fetched_count: items.length,
            inserted_count: inserted,
            deduplicated_count: deduplicated,
            finished_at: new Date().toISOString(),
          }),
        });
        await supabaseFetch(env, `/rest/v1/news_sources?id=eq.${source.id}`, {
          method: "PATCH",
          body: JSON.stringify({ last_fetched_at: new Date().toISOString(), last_status: "ok" }),
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      result.sourcesFailed++;
      result.details.push({ source: source.name, status: "failed", fetched: 0, inserted: 0, error: message });
      if (!options.dryRun) {
        await supabaseFetch(env, `/rest/v1/ingestion_jobs?id=eq.${job.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            status: "failed",
            error_message: message.slice(0, 500),
            finished_at: new Date().toISOString(),
          }),
        });
        await supabaseFetch(env, `/rest/v1/news_sources?id=eq.${source.id}`, {
          method: "PATCH",
          body: JSON.stringify({ last_fetched_at: new Date().toISOString(), last_status: "error" }),
        });
      }
    }
  }
  return result;
}
