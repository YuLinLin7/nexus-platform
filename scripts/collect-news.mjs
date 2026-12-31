/**
 * 本地运行新闻采集器（与 Cloudflare Worker 共用同一份核心代码）
 * 用法：npm run collect [-- --force] [-- --dry-run] [-- --source <uuid>]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ProxyAgent, setGlobalDispatcher } from "undici";
import { runCollection } from "../workers/news-collector/src/collector.ts";

// 本机若配置了 HTTPS_PROXY，Node 原生 fetch 不会自动使用；Workers 环境不需要此设置。
if (process.env.HTTPS_PROXY || process.env.https_proxy) {
  setGlobalDispatcher(new ProxyAgent(process.env.HTTPS_PROXY || process.env.https_proxy));
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envFile = path.join(root, ".env.local");
if (!fs.existsSync(envFile)) {
  console.error("缺少 .env.local，请先填入 Supabase 配置。");
  process.exit(1);
}
const env = Object.fromEntries(
  fs
    .readFileSync(envFile, "utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim() && !line.trim().startsWith("#") && line.includes("="))
    .map((line) => {
      const i = line.indexOf("=");
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
    }),
);

const args = process.argv.slice(2);
const options = {
  force: args.includes("--force"),
  dryRun: args.includes("--dry-run"),
  sourceId: args.includes("--source") ? args[args.indexOf("--source") + 1] : undefined,
};

try {
  const result = await runCollection(
    {
      SUPABASE_URL: env.NEXT_PUBLIC_SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY: env.SUPABASE_SERVICE_ROLE_KEY,
      MAX_ARTICLES_PER_SOURCE: env.MAX_ARTICLES_PER_SOURCE || "15",
    },
    options,
  );
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error("采集失败：", error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
