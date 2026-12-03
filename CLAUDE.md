# Conservation Reporting Platform — project context

This file is the authority on what the platform is for and how to work on it. It replaces the
`../CLAUDE.md` of the UTS Honours project this repo came out of (moved out 1 Dec 2026); anything
that still points at that file should point here.

## What it is

A reporting tool for **Australian threatened-species researchers and conservation practitioners**.
It takes the occurrence records the Atlas of Living Australia (ALA) holds for nationally
threatened taxa and turns them into a short list of things worth a practitioner's attention each
month, each one traceable to the records, windows and thresholds behind it.

The five insights (the product's core, all computed by the "calculated" pipeline):

1. **Silent species and evidence gaps** — threatened taxa with no record in 36 months, or too few
   records since 2015 to judge; nationally and by IBRA bioregion.
2. **Range change** — area of occupancy (IUCN criterion B grids, 2 km and 10 km), 2017–19 against
   2022–24.
3. **Reporting-rate trend** — how often a taxon is recorded relative to recording effort for its
   group in the same cells, with a 95% interval.
4. **Regional co-movement** — bioregions where several threatened taxa moved the same way.
5. **Notable records** — records far outside a taxon's known range, in a new bioregion, or out of
   season.

Every threshold lives in `backend/src/analysis/params.ts`, is versioned, and is written into each
run, so a result can always be traced to the settings that produced it.

## Who it is for, and what they need from it

Researchers, threatened-species recovery teams, NGO and agency ecologists. What they need, in
order:

- **Trust:** the method and its limits visible beside every number: sampling bias, publication
  lag, managed populations, generalised coordinates. The platform flags things to look at. It is
  not a listing assessment and must never read like one.
- **Their species and their region:** find a taxon or bioregion quickly and see everything about
  it.
- **Something to take away:** figures they can cite, export and check against their own data.
- **A way to say "this is wrong":** practitioner corrections are the most valuable input the
  platform gets.

## Current phase: researcher preview (from Dec 2026)

A hosted preview that real researchers can use and comment on. The plan is
`docs/researcher-preview-plan.md`. **Live since 1 Dec 2026**, on the production domain
https://fieldledger.au since 3 Dec 2026 (the old workers.dev address redirects there). It began
invite-only behind Cloudflare Access; since 3 Dec 2026 it's **open to everyone, with no sign-in**,
so everything the site and `/api` serve is public. How it's hosted, how to publish data and
deploy, and how to read feedback are in `docs/deploy.md`.
While feedback comes in, prefer work that serves the preview's users over new analysis, and
treat feedback in `feedback.entries` as the main input to what's built next.

What comes after the preview is `docs/platform-plan.md`: the product shape (organised by species
and place, flags not verdicts, everything citable and pinned to a run), the data tiers, and
phases A–F. Its section 6 records decisions already made. Follow them rather than re-opening
them, unless preview feedback contradicts one.

The data is a **frozen corpus**: ALA bulk download DOI `10.26197/ala.40eee344-07ce-48d2-9ec2-be39574ff4c7`,
2,108,546 records of nationally threatened taxa, 2015 to end of September 2026. The report month
is 2026-09. Monthly refresh is a later phase.

## Principles (carried over from the honours ethics pillars, now product rules)

1. **Polite harvesting.** Harvests run from the CLI only, never from a page load. They are
   rate-limited, with an identifying User-Agent and a real contact. A DOI-minting download needs
   `--confirm-doi`.
2. **Contributor privacy.** Observer identifiers are replaced with irreversible pseudonyms and
   never served.
3. **Attribution.** Anything shown or exported carries the corpus DOI and credits ALA and its
   contributing datasets. ALA records come under mixed licences, some non-commercial, so keep
   that in mind before any commercial use.
4. **Sensitive-species protection.** Precise coordinates are stored but never served. The public
   API returns aggregates and insights only, at bioregion scale or coarser. Point-level output
   goes through `privacy/coordinates.ts` (about 1.1 km) and only after a deliberate decision.
5. **Transparency of method.** Each insight links to its definition, parameters and caveats.
   Change a threshold → bump `CALCULATED_PARAMS.version`.

## Architecture

```
frontend/   Vue 3 · TypeScript · Vite · Tailwind v4 · shadcn-vue · D3 · Vue Router
backend/    Hono · Node · TypeScript · pg · Anthropic SDK (AI arm only)
            src/api/portal.ts        the read-only portal API (the only thing the site calls)
            src/ingestion/           ALA harvest → frozen snapshot → canonical record → Postgres
            src/analysis/calculated  the five insights
            db/migrations/           schema, applied in order by `npm run db:migrate`
docker-compose.yml                   local Postgres 17 + PostGIS 3.5 on localhost:54329
```

- **Data flow:** harvest (network) → freeze raw responses under `backend/data/snapshots/` → adapt
  (offline, re-runnable) → `corpus` schema → `npm run analyse -- calculated` → `analysis` schema
  → portal API → site.
- **Snapshots are the source of truth.** The database can be rebuilt from them with no network
  traffic; see the README. They live on disk only: pages are git-ignored and the manifests carry
  sha256 hashes. They cannot be re-fetched once ALA moves on. A copy is in the R2 bucket
  `conservation-snapshots` (prefix `2026-12-01/`); `scripts/rebuild-db.sh` rebuilds the local
  database from them in about 15 minutes.
- **Hosting:** `backend/src/worker.ts` (Cloudflare Worker, site and `/api` on one origin) →
  Hyperdrive → Supabase. The hosted database holds only what `db/publish/build.sql` publishes:
  the `portal` aggregates, `analysis`, `corpus.taxa` and `feedback`, never a record. Portal routes
  must read corpus figures from `portal.*`, not `corpus.occurrences`, or they will break when
  hosted. Route code gets its connection from `db/portalDb.ts`, never `db/pool.ts`.

## Honours-era components (keep, but not the product)

The honours project compared the calculated pipeline against an **AI arm**: Claude, with
read-only SQL through the `ai_reader` role, answering the same briefs. A scorer compared the two,
and a "manual route" baseline modelled the unaided effort. These remain:

- Code: `src/analysis/ai/`, `src/analysis/compare/`, `src/analysis/baseline/`. Tables:
  `analysis.ai_queries` and the comparison tables. Data: `backend/data/ai-runs/`,
  `backend/data/evaluation/`.
- Portal: `/evaluation`, `/runs/:id`, the baseline panels.

Don't delete them. They are the evidence behind the method and may become an "ask a question"
feature later. Do move them out of the researcher's main path: they answer "how good is an AI
at this?", not "what is happening to my species?". Don't run the AI arm casually; it spends API
credit.

## Working conventions

- Backend imports use explicit `.ts` extensions (tsconfig `allowImportingTsExtensions`; build
  rewrites them).
- Ports: API 8000, site 5173. `VITE_API_BASE_URL` and `ALLOWED_ORIGINS` must agree.
- Secrets live in `backend/.env` / `frontend/.env.*` and are never committed. The Anthropic key is
  read only in `ingestion/config/anthropic.ts`.
- Portal sort and filter keys are fixed SQL fragments, never interpolated input.
- Corpus-derived figures the site needs go into `db/publish/build.sql` as aggregates (bioregion
  scale or coarser), then `npm run publish:build && npm run publish:push`.
- Times and dates for people are Australia/Sydney. Record dates use the Australian Eastern local
  date (`event_day`).
- Curated fixes to ALA names go in `corpus.taxon_name_overrides`, so a re-adapt can't undo them.
- The harvester's contact is not committed: set `INGESTION_USER_AGENT` in `backend/.env` before
  any harvest.
