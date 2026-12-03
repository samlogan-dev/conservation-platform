# Deploying the researcher preview

```
anyone ─▶ https://fieldledger.au (public, no sign-in)
           └─▶ Worker "conservation-preview" (Cloudflare account sam@samlogan.com.au)
                 ├─ static assets: frontend/dist
                 └─ /api/*: backend/src/worker.ts → the Hono portal routes
                       └─▶ Hyperdrive "conservation-preview" (52e3a16643f14f289e0a3638a0e91116)
                             └─▶ Supabase "conservation-preview" (bbskgflsiunfmkyncvbt, Sydney)
                                   schemas: analysis, portal, corpus.taxa, feedback
```

The hosted database holds aggregates and insights only, never `corpus.occurrences`. Precise
coordinates and observer fields stay on the machine that holds the snapshots. Notable records of
taxa that ALA protects in a state (`figures.protected`) aren't pushed either. Only their count per
taxon goes up (`portal.withheld_notable_records`), and the push fails if any reach the hosted
database.

## Domain

**fieldledger.au** is the production domain (bought 3 Dec 2026). It's registered at Porkbun
(account samlogan1) with its nameservers pointed at Cloudflare (amir / tiffany.ns.cloudflare.com);
the zone is in the same Cloudflare account as the Worker. `backend/wrangler.jsonc` attaches
`fieldledger.au` and `www.fieldledger.au` to the Worker as custom domains, so `wrangler deploy`
manages their DNS records and certificates; don't add A/CNAME records for them by hand.

`backend/src/worker.ts` 301-redirects `www.fieldledger.au` and
`conservation-preview.samlogan.workers.dev` to `https://fieldledger.au` (path and query kept),
so old invitation links still work. For that the Worker runs before static assets on every
request (`run_worker_first: true`).

## Credentials (none committed)

`backend/.env.supabase` (git-ignored, on Sam's Mac):

| Key | Used for |
|---|---|
| `SUPABASE_REF` | the project ref |
| `LOADER_PASSWORD` | role `loader`: owns the published schemas and runs `publish:push` |
| `PORTAL_READER_PASSWORD` | role `portal_reader`: what Hyperdrive connects as. It can select on the published tables and insert into `feedback.entries`, nothing else, with a 15 s statement timeout |
| `FEEDBACK_SALT` | also set as the Worker secret `FEEDBACK_SALT` (IP hashing for the feedback rate limit) |

If that file is lost, reset the role passwords from the Supabase SQL editor
(`alter role loader password '…'`), update the Hyperdrive config
(`wrangler hyperdrive update 52e3a16643f14f289e0a3638a0e91116 --origin-password …`), and write
a new file.

## Publish new data

After a corpus load or a new calculated run:

```bash
cd backend
npm run publish:build      # rebuild the portal schema (aggregates) locally
npm run publish:push       # replace analysis, portal and corpus.taxa on Supabase in one transaction
```

`feedback.entries` is never touched by a push.

## Deploy code

```bash
cd backend
npm run deploy             # builds frontend/dist, then wrangler deploy
```

The frontend builds with `VITE_API_BASE_URL` unset, which defaults to `/api` (same origin).

Local equivalents: `npm run dev` (Node API on 8000) with `npm --prefix ../frontend run dev`,
or the whole Worker against the local database with
`backend/node_modules/.bin/wrangler dev --config backend/wrangler.jsonc --port 8787`
(after `npm --prefix frontend run build`).

## Access: public

The site has been open to everyone since 3 Dec 2026, with no sign-in. Until then it sat behind
Cloudflare Access (Zero Trust team `little-surf-e77e`, email one-time PIN). Both Access apps were
removed: the self-hosted "fieldledger.au" app was deleted, and Worker Access was removed on the
Worker's Access tab. The policy **"Invited researchers (conservation preview)"** is kept under
Zero Trust → Access controls → Policies, so gating can come back in a few minutes: create a
self-hosted app for `fieldledger.au` and `*.fieldledger.au` with that policy (the zone must be
active first).

Being public is safe only because of how the hosted database is built (aggregates at bioregion
scale or coarser, no records, coordinates or observer fields; protected taxa's notable records
withheld). Keep it that way: anything added to `db/publish/build.sql` or the portal routes is
published to the world.

Other protections that matter now:

- **AI training crawlers are blocked** on the fieldledger.au zone (Security → Settings → AI
  Crawler and Agent access policies → Training: Block), because ALA records come under mixed
  licences, some non-commercial. Search engines and user agents are allowed.
- **Feedback** is rate-limited per client (a salted hash of the IP) and overall per hour, in
  `portal.ts`.
- **API load:** each query has a 15 s statement timeout. Responses aren't cached yet
  (`Cache-Control: private, no-store`). Add caching if traffic grows.

To check it's public: `curl -sI https://fieldledger.au/` should return 200, and
`https://www.fieldledger.au/` a 301 to the apex.

## Reading feedback

Supabase → SQL editor:

```sql
select created_at at time zone 'Australia/Sydney' as at, kind, page, insight_id, taxon_concept_id, region,
       comment, name, email, affiliation, access_email
from feedback.entries order by created_at desc;
```

`access_email` was the Access identity of whoever was signed in. It's filled only for entries
from before 3 Dec 2026, when the site was opened. Now the only contact is what people type in.

The table is owned by `loader`. The SQL editor can read it, but deleting rows (e.g. test
entries) needs the owner: `psql` as `loader` with `LOADER_PASSWORD`.

## Backups

- Snapshots (the irreplaceable raw downloads): R2 bucket `conservation-snapshots`, prefix
  `2026-12-01/`. That's a tar of `backend/data/snapshots` split into 250 MB parts, plus `SHA256SUMS`.
  To restore: download the parts, run `shasum -a 256 -c SHA256SUMS`, then
  `cat snapshots-2026-12-01.tar.part-* | tar -xf - -C backend/data`.
- Hosted database: Supabase daily backups. Everything except `feedback` can be re-published
  from a local rebuild (`scripts/rebuild-db.sh`, then the publish steps above).
