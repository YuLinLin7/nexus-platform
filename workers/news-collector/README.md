# NEXUS 新闻自动采集器（Cloudflare Workers 预留模块）

> 本模块将在 **阶段 4** 正式实现并部署到 Cloudflare Workers。

## 设计约束
1. 仅支持合规公开数据源：**RSS 2.0 / Atom / 官方公开 API**。
2. 严禁无节制抓取不稳定 HTML 页面，严禁绕过登录、付费墙或反爬限制。
3. 使用 Cloudflare Cron Triggers 定时触发，按 `news_sources.fetch_interval_minutes` 与 `site_settings.ingestion_control.globalPaused` 决定是否执行。
4. 通过 `COLLECTOR_INTERNAL_SECRET` 对接 Next.js 内部入库接口 `/api/internal/ingest`（绝不直接暴露给前端）。
5. 入库前完成：URL 规范化 → SHA-256 `url_hash` 去重 → 关键词/来源默认分类识别 → 失败指数退避重试（默认最多 3 次）→ 写入 `ingestion_jobs` 状态日志。
6. 若配置了 `AI_SUMMARY_API_KEY`，可生成辅助摘要，但**必须**强制保留 `original_url` 与来源名称并标记 `summary_type = 'ai_verified'`，严禁编造事实。
