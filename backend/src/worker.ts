import { Hono, type ExecutionContext } from "hono";
import pg from "pg";
import { portal } from "./api/portal.ts";
import { withDb } from "./db/portalDb.ts";

/**
 * Cloudflare Worker entry for the hosted preview. The Worker serves the built site as static
 * assets (wrangler.jsonc) and runs first for every request (to redirect www and workers.dev to
 * fieldledger.au), passing non-API paths to ASSETS, so the site and its API share an
 * origin and need no CORS. Page routes get the app shell (index.html) directly: handed the raw
 * path, ASSETS normalises it with a 307 that turns a taxon URL (/taxa/https%3A%2F%2F…) into
 * /taxa/https%3A/…, which no longer names the taxon, so every shared species link broke. Each API request gets its own Postgres connection through
 * Hyperdrive, which pools and caches in front of the Supabase database.
 *
 * Bindings and secrets: HYPERDRIVE, ASSETS, and FEEDBACK_SALT (a Worker secret, read through
 * process.env under nodejs_compat).
 */
interface Env {
  HYPERDRIVE: { connectionString: string };
  ASSETS: { fetch: (request: Request) => Promise<Response> };
}

/** The production hostname. Requests to www or the workers.dev hostname are sent here. */
const CANONICAL_HOST = "fieldledger.au";
const REDIRECT_HOSTS = (host: string) => host === `www.${CANONICAL_HOST}` || host.endsWith(".workers.dev");

/** A request for a built file (/assets/…, /favicon.svg) rather than a page route of the app. */
const isFile = (pathname: string) => pathname.startsWith("/assets/") || /\/[^/]+\.[a-z0-9]+$/i.test(pathname);

const app = new Hono<{ Bindings: Env }>({ strict: false });
app.route("/api", portal);
app.notFound((c) => c.json({ error: "not found" }, 404));

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (REDIRECT_HOSTS(url.hostname)) {
      url.protocol = "https:";
      url.hostname = CANONICAL_HOST;
      url.port = "";
      return Response.redirect(url.toString(), 301);
    }
    if (!url.pathname.startsWith("/api")) {
      if (isFile(url.pathname)) return env.ASSETS.fetch(request);
      return env.ASSETS.fetch(new Request(new URL("/", url), request));
    }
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
