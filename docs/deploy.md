# Deploying the researcher preview

```
researcher ─▶ Cloudflare Access (email one-time PIN, allowlist; Zero Trust team little-surf-e77e)
               └─▶ Worker "conservation-preview" (Cloudflare account sam@samlogan.com.au)
                     ├─ static assets: frontend/dist
                     └─ /api/*: backend/src/worker.ts → the Hono portal routes
                           └─▶ Hyperdrive "conservation-preview" (52e3a16643f14f289e0a3638a0e91116)
                                 └─▶ Supabase "conservation-preview" (bbskgflsiunfmkyncvbt, Sydney)
                                       schemas: analysis, portal, corpus.taxa, feedback
```

The hosted database holds aggregates and insights only, never `corpus.occurrences`. Precise
coordinates and observer fields stay on the machine that holds the snapshots.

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

## Access: who can get in

The Worker's Access tab protects all traffic, production and previews. It links to the Zero
Trust application "conservation-preview - Cloudflare Workers", which has one policy:
**"Invited researchers (conservation preview)"**, Allow, Include → Emails. On 1 Dec 2026 it
lists only sam@samlogan.com.au.

To invite someone: Zero Trust → Access controls → Policies → "Invited researchers
(conservation preview)" → add their email under Include → Emails → Save. They sign in with a
**one-time PIN** emailed to that address (added as an identity provider on 1 Dec 2026). There's
no password, and they need no Cloudflare account. Anyone signed in to this Cloudflare account
in their browser also gets through via the Cloudflare login method.

To check who's blocked: `curl -sI https://conservation-preview.samlogan.workers.dev/` should
return 302 to `little-surf-e77e.cloudflareaccess.com`.

To open the site to everyone later, delete the Access application. Don't do that before the
method has been reviewed.

## Reading feedback

Supabase → SQL editor:

```sql
select created_at at time zone 'Australia/Sydney' as at, kind, page, insight_id, taxon_concept_id, region,
       comment, name, email, affiliation, access_email
from feedback.entries order by created_at desc;
```

`access_email` is the Access identity of whoever was signed in, recorded even when they leave
the form's email blank.

The table is owned by `loader`. The SQL editor can read it, but deleting rows (e.g. test
entries) needs the owner: `psql` as `loader` with `LOADER_PASSWORD`.

## Backups

- Snapshots (the irreplaceable raw downloads): R2 bucket `conservation-snapshots`, prefix
  `2026-12-01/`. That's a tar of `backend/data/snapshots` split into 250 MB parts, plus `SHA256SUMS`.
  To restore: download the parts, run `shasum -a 256 -c SHA256SUMS`, then
  `cat snapshots-2026-12-01.tar.part-* | tar -xf - -C backend/data`.
- Hosted database: Supabase daily backups. Everything except `feedback` can be re-published
  from a local rebuild (`scripts/rebuild-db.sh`, then the publish steps above).
