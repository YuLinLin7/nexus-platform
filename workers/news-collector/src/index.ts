import { runCollection, type CollectorEnv, type CollectionResult } from "./collector";

export interface WorkerEnv extends CollectorEnv {
  COLLECTOR_INTERNAL_SECRET: string;
}

interface ExecutionContextLite {
  waitUntil(promise: Promise<unknown>): void;
}

/** Cloudflare Cron 定时入口：每 15 分钟由 wrangler.toml 触发 */
async function scheduled(
  _controller: { scheduledTime: number; cron: string },
  env: WorkerEnv,
  ctx: ExecutionContextLite,
): Promise<void> {
  ctx.waitUntil(
    runCollection(env)
      .then((result: CollectionResult) => {
        console.log("NEXUS scheduled collection:", JSON.stringify(result));
      })
      .catch((error: unknown) => {
        console.error("NEXUS scheduled collection failed:", error);
      }),
  );
}

/** 手动触发入口：POST / 携带 Bearer COLLECTOR_INTERNAL_SECRET */
async function fetch(request: Request, env: WorkerEnv): Promise<Response> {
  if (request.method !== "POST") {
    return Response.json({ error: "Method Not Allowed" }, { status: 405 });
  }
  const auth = request.headers.get("authorization");
  if (!env.COLLECTOR_INTERNAL_SECRET || auth !== `Bearer ${env.COLLECTOR_INTERNAL_SECRET}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = (await request.json().catch(() => ({}))) as {
      force?: boolean;
      sourceId?: string;
      dryRun?: boolean;
    };
    const result = await runCollection(env, {
      force: body.force === true,
      sourceId: body.sourceId,
      dryRun: body.dryRun === true,
    });
    return Response.json(result);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}

export default { scheduled, fetch };
