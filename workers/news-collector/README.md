# NEXUS 新闻自动采集器（阶段 4 已实现）

## 设计约束（已落实）
1. 仅支持合规公开数据源：**RSS 2.0 / Atom / 官方公开 API**（`news_sources.source_type`）。
2. 严禁无节制抓取不稳定 HTML 页面，严禁绕过登录、付费墙或反爬限制。
3. Cloudflare Cron Triggers 每 15 分钟触发（`wrangler.toml`），按 `news_sources.fetch_interval_minutes` 与 `site_settings.ingestion_control.globalPaused` 决定是否执行。
4. 入库前完成：URL 规范化（去追踪参数/锚点）→ SHA-256 `url_hash` 去重（`resolution=ignore-duplicates`）→ 关键词 + 来源默认分类识别 → 失败指数退避重试（默认最多 3 次）→ 写入 `ingestion_jobs` 与 `news_sources.last_status`。
5. 仅保留**原始 RSS 摘要**（`summary_type='source'`），不调用 AI，不编造正文；始终保留 `original_url` 与来源信息。
6. `composite_score` 与 `src/lib/ranking.ts` 公式一致，权重读取 `site_settings.ranking_weights`。

## 文件结构
- `src/collector.ts`：核心逻辑（Workers 与 Node 22+ 通用，依赖 `fast-xml-parser` 与 Web Crypto）。
- `src/index.ts`：Cloudflare Worker 入口（`scheduled` 定时 + `fetch` 手动触发）。
- `wrangler.toml`：Cron `*/15 * * * *` 与 `MAX_ARTICLES_PER_SOURCE=15`。
- `scripts/seed-sources.mjs`：幂等登记 8 个公开 RSS 来源。
- `scripts/collect-news.mjs`：本地 CLI 运行器（自动识别 `HTTPS_PROXY`）。

## 本地运行
```powershell
cd D:\DATA\Demo\workspace\NEXUS
node scripts/seed-sources.mjs
npm run collect:dry -- --force   # 只解析不写库
npm run collect -- --force       # 真实抓取并入库（--force 忽略全局暂停与间隔）
```

## 部署到 Cloudflare Workers
```powershell
cd D:\DATA\Demo\workspace\NEXUS
npx wrangler login
cd workers/news-collector
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
npx wrangler secret put COLLECTOR_INTERNAL_SECRET
cd ..\..
npm run collector:deploy
```
手动触发测试：
```powershell
curl -X POST https://nexus-news-collector.<你的子域>.workers.dev/ `
  -H "Authorization: Bearer <COLLECTOR_INTERNAL_SECRET>" `
  -H "Content-Type: application/json" -d '{"force":true}'
```
> 架构决定：Worker 直接通过 Supabase REST（Service Role Key 仅存于 Worker Secrets）读写，不经过 Next.js 内部接口，减少一跳与 Vercel 函数超时风险；`COLLECTOR_INTERNAL_SECRET` 仅保护手动 HTTP 触发入口。
