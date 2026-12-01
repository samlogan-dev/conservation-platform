import { Hono, type ExecutionContext } from "hono";
import pg from "pg";
import { portal } from "./api/portal.ts";
import { withDb } from "./db/portalDb.ts";

/**
 * Cloudflare Worker entry for the hosted preview. The Worker serves the built site as static
 * assets (wrangler.jsonc) and runs first only for `/api/*`, so the site and its API share an
 * origin and need no CORS. Each API request gets its own Postgres connection through
 * Hyperdrive, which pools and caches in front of the Supabase database.
 *
 * Bindings and secrets: HYPERDRIVE, ASSETS, and FEEDBACK_SALT (a Worker secret, read through
 * process.env under nodejs_compat).
 */
interface Env {
  HYPERDRIVE: { connectionString: string };
  ASSETS: { fetch: (request: Request) => Promise<Response> };
}

const app = new Hono<{ Bindings: Env }>({ strict: false });
app.route("/api", portal);
app.notFound((c) => c.json({ error: "not found" }, 404));

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (!new URL(request.url).pathname.startsWith("/api")) return env.ASSETS.fetch(request);
    const client = new pg.Client({ connectionString: env.HYPERDRIVE.connectionString });
    await client.connect();
    try {
      const response = await withDb(client, () => app.fetch(request, env, ctx));
      if (!response.headers.has("Cache-Control")) response.headers.set("Cache-Control", "private, no-store");
      return response;
    } finally {
      ctx.waitUntil(client.end());
    }
  },
};
