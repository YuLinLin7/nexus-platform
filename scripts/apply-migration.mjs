/**
 * NEXUS 数据库迁移执行器（直连字符串，无需 Supabase CLI / Docker / SQL Editor）
 * 用法：
 *   1. 复制 .env.example 为 .env.local，填入 SUPABASE_DB_URL（Dashboard -> Connect -> Direct connection）
 *   2. npm run db:migrate
 * 安全：SUPABASE_DB_URL 仅用于本机脚本，严禁添加 NEXT_PUBLIC_ 前缀或提交到 Git。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const result = {};
  for (const rawLine of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

const env = {
  ...loadEnvFile(path.join(root, ".env")),
  ...loadEnvFile(path.join(root, ".env.local")),
  ...process.env,
};

const connectionString = env.SUPABASE_DB_URL;
if (!connectionString) {
  console.error("缺少 SUPABASE_DB_URL：请在 .env.local 中填入 Supabase 直连字符串。");
  process.exit(1);
}

const sqlPath = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(root, "supabase/migrations/20261231225000_avatars_storage.sql");
if (!fs.existsSync(sqlPath)) {
  console.error(`找不到迁移文件：${sqlPath}`);
  process.exit(1);
}

const sql = fs.readFileSync(sqlPath, "utf8");
const useSsl = env.SUPABASE_DB_SSL !== "false" && connectionString.includes("supabase.co");
const client = new pg.Client({
  connectionString,
  ssl: useSsl ? { rejectUnauthorized: false } : undefined,
  connectionTimeoutMillis: 15000,
});

try {
  await client.connect();
  console.log(`已连接数据库，执行迁移：${path.relative(root, sqlPath)}`);
  await client.query(sql);

  const tables = await client.query(
    `select table_name from information_schema.tables
     where table_schema = 'public' order by table_name`,
  );
  console.log(`迁移成功！public schema 共 ${tables.rowCount} 张表：`);
  console.log(tables.rows.map((r) => `  - ${r.table_name}`).join("\n"));
} catch (err) {
  console.error("迁移失败：", err?.message ?? err);
  console.error("提示：若提示 trigger/policy 已存在，说明脚本已执行过，请勿重复运行。");
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
