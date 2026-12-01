import { AsyncLocalStorage } from "node:async_hooks";
import type { QueryResult, QueryResultRow } from "pg";

/**
 * The portal API's database handle, independent of where the API runs.
 *
 * On Node (local dev) it is the shared `pg.Pool` from `pool.ts`, registered by `index.ts`. On
 * Cloudflare Workers a connection cannot outlive the request that opened it, so `worker.ts`
 * opens one `pg.Client` per request through Hyperdrive and runs the request inside `withDb`.
 * Route code calls `db()` either way and never imports `pool.ts`, which keeps `dotenv` and the
 * Node pool out of the Worker bundle.
 */
export interface Queryable {
  query<R extends QueryResultRow = any>(text: string, values?: unknown[]): Promise<QueryResult<R>>;
}

const requestDb = new AsyncLocalStorage<Queryable>();
let fallback: (() => Queryable) | null = null;

/** Register the process-wide handle (Node). */
export function setDefaultDb(get: () => Queryable): void {
  fallback = get;
}

/** Run `fn` with `q` as the database for everything it calls (Workers, one per request). */
export function withDb<T>(q: Queryable, fn: () => T): T {
  return requestDb.run(q, fn);
}

export function db(): Queryable {
  const q = requestDb.getStore() ?? fallback?.();
  if (!q) throw new Error("no database handle: call setDefaultDb or withDb first");
  return q;
}
