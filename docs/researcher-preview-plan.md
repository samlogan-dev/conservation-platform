# Researcher preview: plan

**Goal:** a hosted, invite-only version of the platform that a small group of threatened-species
researchers can use on their own species and regions, and tell us what's wrong, missing or
useful. Their feedback decides what gets built next.

**Not in scope for the preview:** monthly data refresh, user accounts, alerts, the AI arm as a
feature, sources beyond ALA. The corpus stays frozen at the end of September 2026, and the site
says so.

Drafted 1 Dec 2026.

## Status (overnight 1–2 Dec 2026)

Phases 0–2 are done. The preview is live at https://fieldledger.au (from 3 Dec 2026; first on workers.dev).
It started invite-only behind Cloudflare Access; on 3 Dec 2026 Sam opened it to everyone, with no
sign-in, ahead of the review the plan below assumed. Phase 3 is Sam's: the invitation draft is in
`docs/researcher-invite.md`. Operations are in `docs/deploy.md`. What changed from this plan:

- **Hosted data is aggregates only.** Instead of shipping the 2M-record corpus to Supabase,
  `db/publish/build.sql` precomputes everything the site reads from records. The hosted database
  is about 16 MB and holds no record, coordinate or observer field. Supabase needs no PostGIS.
- **The rebuilt run matches the honours run on every alert flag:** 376 silent, 35 contractions,
  93 reporting-rate declines, 4 co-declines, 41 notable records, 882 silent-species insights in
  total. Two positive-flag counts differ from the figures in `howItWorksData.ts` (range
  expansions 234 against 228, reporting-rate increases 116 against 111). **Traced 2 Dec 2026:** the
  rebuild had no managed-population rules (migrations 009/011/013 seeded them by joining an empty
  `corpus.taxa`), so haven and reintroduced populations read as wild. Migration 024 fixes it, and
  the rebuilt run gives 228 and 111, matching the page. The hosted preview still shows the
  rule-less run until the next publish.
- **The Koala is under-counted.** ALA's listed Koala (`ALA_DR30474_560`) has only 8 records since
  2015, so most Koala records probably sit under a different taxon concept. Its display name was
  also malformed, now fixed via `corpus.taxon_name_overrides`. Expect researchers to raise this.
  The fix is a method decision: mapping listing concepts to the species concepts their records
  use.
- AI-arm runs aren't in the rebuilt database. The evaluation page renders from the committed
  `backend/data/evaluation/summary.json`.

---

## Phase 0: Get back to a working baseline (local)

The local database was lost in the move out of the honours folder. The snapshots are all on disk.

1. Back up `backend/data/snapshots/` (about 760 MB, git-ignored, irreplaceable) to somewhere
   durable, such as an R2 bucket or a drive.
2. Rebuild the database from the snapshots (README, "Rebuilding the database"). Then check that
   the new calculated run's insight counts match run `a988ad1a`, the one `howItWorksData.ts` and
   the evaluation summary were taken from. If they differ, find out why before going further.
3. Record the database size per table. It sets the hosting tier.
4. Finish or park the uncommitted "How it works" page, and commit.
5. Clear cruft: delete `backend/src/config.ts` and the Supabase entries in both `.env.example`
   files, and change the User-Agent away from "UTS Honours research".

**Done when:** `npm run analyse -- calculated` reproduces the honours run, both typechecks pass,
and the tree is clean.

## Phase 1: Reshape the site for researchers

The current site is organised around the honours question: report, then evaluation. A researcher
arrives with a species or a place in mind. Minimum changes for the preview:

| Change | Why |
|---|---|
| **Species and bioregion search** in the header, by common or scientific name | The first thing every researcher will do. Today a taxon page is reachable only through an insight. |
| **Navigation:** Report · Species · Bioregions · Methods · About. Evaluation and runs move under Methods → "How this was evaluated". | Keeps the honours evidence and gets it out of the way. |
| **Methods page:** one section per insight with its definition, the thresholds from the run's `params`, and caveats (sampling bias, publication lag, managed populations, generalised coordinates, "not a listing assessment"). Every insight row links to its section. | Trust. Researchers will judge the platform on its caveats before its findings. |
| **Preview banner:** "Preview: data frozen at 30 Sep 2026 · tell us what's wrong" | Sets expectations and invites feedback. |
| **Feedback:** a "Comment on this" control on every insight, species and bioregion page, plus a general form. It records the page or insight id, the comment, a type (wrong / missing / useful / other) and an optional name, email and affiliation. Writes to a new `feedback.entries` table, the site's only write path, rate-limited. | Feedback tied to a specific insight is worth far more than an email saying "looks good". |
| **CSV export** of any insight list or taxon page (aggregates only, with the DOI and citation in a header row) | Researchers check figures against their own data. |
| **Data and citation page:** ALA credit, the corpus DOI, a dataset licence summary, how to cite the platform, contact | Attribution principle. Also needed before anyone cites a figure. |
| **About:** who built it, status, what's next, privacy note for feedback | Context for invitees who have never heard of it. |

Leave the AI arm, the scorer and the baseline code untouched. They don't run in the hosted
version.

**Done when:** someone new can find their species in under 30 seconds, see why each flag was
raised and what might make it wrong, export it, and leave a comment, all checked in the browser.

## Phase 2: Host it

### Recommendation: Cloudflare Worker + Supabase Postgres (Sydney)

```
researcher ──▶ Cloudflare Access (email one-time PIN, allowlist)
                 └─▶ one Cloudflare Worker
                        ├─ static assets: the built Vue site
                        └─ /api/*: the existing Hono portal routes
                               └─▶ Hyperdrive (pooling + query cache)
                                       └─▶ Supabase Postgres 17 + PostGIS, ap-southeast-2 (Sydney)
```

Why this setup:

- **Same origin.** The Worker serves both the site and `/api`, so there's no CORS setup and no
  second host.
- **Read-heavy and frozen data.** Hyperdrive's query cache suits it, and the existing 10-minute
  corpus-facts cache can stay.
- **Access gate for nothing extra.** Cloudflare Access is free for under 50 users and gives a
  per-person invite list with no login code to write. It is the right control for a preview whose
  findings haven't been vetted by the people they're about.
- **Familiar stack.** Supabase supports PostGIS and has a Sydney region, which keeps Australian
  data in Australia. The Wategos Ventures org and Cloudflare are both already in use.
- **Fallback.** If the Workers port fights `pg`, run the unchanged Node backend in a container in
  Sydney (Fly.io or Render) behind the same Access gate. Only the API host changes.

### Steps

1. **Port the API entry to Workers.** Hono runs on Workers natively. Replace the
   `@hono/node-server` entry and `dotenv` with a Workers `fetch` export, give `db/pool.ts` a
   per-request client from the Hyperdrive binding (`nodejs_compat`), and serve
   `frontend/dist` as static assets with SPA fallback. Keep the Node entry for local dev.
2. **Database.** Create a Supabase project (Sydney, Pro tier, since the free tier's 500 MB is too
   small). Load it with `pg_dump` from the rebuilt local database, `corpus` and `analysis` schemas
   only, rather than running ingestion against it. Also:
   - Turn off the Data API (PostgREST) or confirm these schemas aren't exposed. The Worker is the
     only reader.
   - Create a least-privilege `portal_reader` role: `select` on what the routes read, `insert` on
     `feedback.entries` only.
   - Don't create `ai_reader` there.
3. **Domain and gate.** Use a subdomain on a domain Sam owns (to decide). Put a Cloudflare Access
   application over the whole hostname with an email allowlist. Turn on Cloudflare Web Analytics
   (no cookies).
4. **Deploy and check.** Use `wrangler deploy`. Run a smoke test of every route against the
   hosted database, confirm no response contains coordinates or observer fields, and test the
   feedback write and its rate limit.
5. **Operations.** Supabase daily backups (Pro). Export the feedback table weekly. Add an uptime
   check. Keep secrets in Worker secrets and Hyperdrive config, never in the repo.

**Rough running cost:** Supabase Pro about US$25/month (less if the org already pays for Pro and
this is an extra project), plus Workers Paid US$5/month if the free limits are exceeded. Access
and Web Analytics are free at this size. Confirm the tier against the measured database size from
Phase 0.

**Done when:** an allowlisted researcher can sign in with an email PIN, use every page, export a
CSV and leave feedback that lands in the table, and someone not on the list can't get past the
gate.

## Phase 3: Share and collect feedback

1. **Invitees.** Start with 5–10 researchers who know specific taxa or regions well enough to spot
   a wrong flag.
2. **Invitation.** A short brief: what the platform is, that the data is frozen and the platform
   is a preview, and four questions:
   - Look up two species you know well. Are the flags right? What's missing?
   - Which insight would you actually use, and for what decision or report?
   - What would you need before citing a figure from it?
   - What would make you come back monthly?
3. **Window.** Two to three weeks, with a reminder halfway through.
4. **Triage.** Each week, tag feedback as data issue, method issue, missing feature or UX. The
   method issues feed `params.ts` (with a version bump). The rest becomes the next plan.

## Later, depending on feedback

Superseded by `platform-plan.md` (2 Dec 2026), which covers the monthly refresh, watchlists and
digests, more sources, the AI arm as "ask the corpus", and open access.

## Open questions for Sam

1. **Researchers:** who are the first ones (people, organisations)? This decides whether the
   preview should foreground particular taxa or regions.
2. **Domain:** which domain and name?
3. **Feedback privacy:** is an optional name, email and affiliation on the feedback form OK? If
   you intend to publish anything about their feedback later, check whether that needs ethics
   approval now that this sits outside the university.
4. **Licensing:** are you planning any commercial use? Some ALA datasets are non-commercial.
