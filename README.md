# Conservation Reporting Platform

A monthly reporting tool for Australian threatened-species researchers and conservation
practitioners. It reads the Atlas of Living Australia's occurrence records for nationally
threatened taxa and reports five things worth attention: silent species and evidence gaps, range
change, reporting-rate trends, regional co-movement, and notable records. Every figure is
traceable to the records, windows and thresholds behind it.

**Status (3 Dec 2026):** a researcher preview is live and open to everyone at
https://fieldledger.au (Cloudflare Worker + Supabase, no sign-in). Hosting, publishing, deploying and invitations are covered in
[`docs/deploy.md`](docs/deploy.md); the plan and its status are in
[`docs/researcher-preview-plan.md`](docs/researcher-preview-plan.md). Project context and working
rules are in [`CLAUDE.md`](CLAUDE.md). The platform began as a UTS Honours research artefact. The
honours evaluation (an AI arm compared against the calculated pipeline) is still in the repo and
described in `CLAUDE.md`.

The data is a frozen corpus: ALA bulk download
[DOI 10.26197/ala.40eee344-07ce-48d2-9ec2-be39574ff4c7](https://doi.org/10.26197/ala.40eee344-07ce-48d2-9ec2-be39574ff4c7),
2,108,546 records, 2015 to the end of September 2026. The portal API serves aggregates and
insights only, never record coordinates or observer details.

```
.
├── frontend/   Vue 3 · TypeScript · Vite · Tailwind v4 · shadcn-vue · D3 · Vue Router · Axios
├── backend/    Hono · Node · TypeScript · Postgres (pg) · Anthropic SDK (AI arm only)
├── docs/       plan, deploy runbook, researcher invitation
├── scripts/    rebuild-db.sh (local DB from snapshots), push-to-supabase.sh (publish)
└── docker-compose.yml   local Postgres 17 + PostGIS 3.5 on localhost:54329
```

## Quick run

With a database already built (otherwise, see the next section):

```bash
docker compose up -d                        # Postgres + PostGIS on localhost:54329
npm --prefix backend run db:migrate
npm --prefix backend run dev                # API on http://localhost:8000
npm --prefix frontend run dev               # site on http://localhost:5173
```

The site reads the latest calculated run that has all five insights.

## Rebuilding the database from snapshots

Everything the site needs can be rebuilt from the frozen snapshots in `backend/data/snapshots/`,
with no network traffic. Those snapshots are about 760 MB, git-ignored, and cannot be re-fetched
once ALA moves on, so back them up. The sequence below is expected from the CLI. It has not yet
been re-run since the repo left the honours folder.

```bash
docker compose up -d
cd backend
npm install && cp .env.example .env
npm run db:migrate
npm run ingest -- adapt threatened-2015-2026-09          # the corpus: 2.1M records
npm run ingest -- adapt listing-members-koala-2015-2026-09   # if harvested: Koala records filed under the species
npm run ingest -- effort-load                            # all-taxa effort per 0.1° cell per month
for g in Aves Mammalia Reptilia Amphibia Plantae; do npm run ingest -- effort-load --group=$g; done
npm run ingest -- regions-load                           # IBRA 7 outlines for the maps
npm run analyse -- calculated                            # the five insights
```

## Ingestion

Harvesting runs from the CLI only. It is rate-limited traffic against someone else's service and
is never triggered by a page load.

```bash
cd backend
npm run ingest -- harvest [harvest]   # fetch, freeze and adapt (default: the smoke-test harvest)
npm run ingest -- adapt <harvest>     # re-derive canonical records from the frozen snapshot
npm run ingest -- report <harvest>    # print the corpus report for the newest run
npm run ingest -- runs <harvest>      # list runs with their corpus hashes
```

`harvest` and `adapt` are separate on purpose. The raw API response is written to disk verbatim
before anything parses it, so when the canonical shape changes the whole corpus is re-derived
from disk with no network traffic, and the bytes stay identical across schema revisions. Two
runs of the same harvest produce the same `corpusHash` when the source has not moved — the
concrete form of the reproducibility claim, printed by `runs`.

Harvests are defined in `config/harvests.ts`. The national threatened-species corpus is one ALA
bulk download (`threatened-2015-2026-09`). The per-species API harvests remain for smaller pulls,
optionally restricted to a state.

```
backend/
├── data/snapshots/<harvest>/<runId>/      manifest.json + pages/ — frozen raw responses
├── db/migrations/                          the database schema, applied by `npm run db:migrate`
├── src/db/                                 connection pools (platform and ai_reader) + migration runner
└── src/ingestion/
    ├── config/       species, regions, harvest windows, politeness, the Anthropic client
    ├── http/         per-host rate limiting + identifying User-Agent (ethics pillar 1)
    ├── snapshot/     verbatim raw responses, run metadata, content hashes
    ├── sources/      the two-function source contract, the registry, and ala/
    ├── canonical/    the record every source maps into, its declared schema, mapping trace
    ├── privacy/      contributor pseudonyms (pillar 2), coordinate fuzzing (pillar 4)
    ├── store/        loads adapted records into Postgres, one transaction per run
    └── analysis/     field coverage, free-text substance, contributing-dataset breakdown
```

### Things ALA does that the adapter absorbs

Each was found against the live API, and each would have produced a silently wrong result if
guessed. The first is the one that matters most.

- **Only the first 5,000 records of a query are reachable, and overshooting returns HTTP 200 with
  an empty page rather than an error.** The harvester partitions the window by date into slices
  under the cap, counts each before paging it, and reconciles after; `complete` is false unless
  every slice balanced. A single day over the cap cannot be split by date and is reported as
  incomplete — the case most likely to bite once a harvest spans many species.
- `pageSize` caps at 100 — 200 and above return HTTP 503.
- Paging is only reproducible with an explicit `sort=id`; the default relevance sort has no
  guaranteed tiebreak. `sort=uuid` is rejected with HTTP 400.
- The record id is requested as `id` and returned as `uuid`; requesting `uuid` returns nothing.
- Fields outside the default view arrive nested under `otherProperties`.
- `eventDate` is epoch milliseconds; `classs` is `class`; `month` is a zero-padded string.
- Free text is asymmetric: queryable as `occurrenceRemarks`, returned as `raw_occurrenceRemarks`.
- Unpopulated fields are omitted entirely rather than returned null — which is why the mapping
  trace distinguishes *absent from source* from *empty in source*.
- The ALA website applies default quality filters the API does not; append
  `disableAllQualityFilters=true` to a search URL to compare like with like.

### The canonical record

Provenance and licence; the taxon and its classification chain (kingdom → genus, taxon concept
id, rank); date; coordinates, uncertainty, state and locality; basis of record and individual
count; an observer pseudonym; two free-text fields; and ALA's own quality assertions. The schema
is declared as data in `canonical/schema.ts` so it can be rendered, checked against and
versioned.

Fields ALA supplies that the record does not keep are declared in `sources/ala/adapter.ts` with
the reason, so the omission stays visible and reversible. Several of those reasons were measured
on the koala/NSW corpus and should be re-checked against a many-species harvest. Restoring a
field is an edit plus `npm run ingest -- adapt`.

Precise coordinates and observer identifiers are stored, never served: coordinates are reduced
to ~1.1 km and observer ids replaced with pseudonyms at the API boundary
(`privacy/coordinates.ts`, `privacy/contributors.ts`).

## Database

Local Postgres 17 with PostGIS, from `docker-compose.yml` (image `imresamu/postgis`, the
multi-architecture build of the official one). Two schemas:

- **`corpus`** — `harvest_runs`, `datasets`, `taxa`, `occurrences` (with a PostGIS point),
  `effort_cells` (all-taxa counts per 0.1° cell and period, the reporting-rate denominator),
  `ibra_regions` (IBRA 7 outlines from ALA's layer `cl1048`, simplified to ~1 km, for maps only), and
  two views: `analysable_occurrences` (valid, dated, telemetry excluded, managed populations
  labelled) and `taxon_tiers` (records since 2015 and whether a taxon has ≥100 of them).
- **`analysis`** — `runs`, `insights` (the record both arms write, so they can be compared by
  key) and `ai_queries` (every query the AI arm ran, with a result hash for re-running).

`datasets.kind` is curated: tracking datasets are `telemetry` and excluded from analysis; AWC
monitoring is `managed`. The seed list is `db/migrations/003_seed_dataset_kinds.sql`.

**The AI arm's role, `ai_reader`**, can read `corpus` and nothing else: no access to `analysis`
(it must not see the calculated arm's answers), no write privilege anywhere, read-only
transactions by default, 30 s statement timeout. The privileges are what hold — verified that
switching the read-only default off still leaves every write refused. A session can lower its own
timeout, so the query tool sets the timeout per transaction rather than relying on the role
default. `npm run db:migrate` creates the role from `AI_READER_PASSWORD`.


### Model calls (AI arm, honours evaluation)

Only the AI arm calls a model; the calculated pipeline and the site do not. `config/anthropic.ts`
is the one place the key is read (`CLAUDE_API_KEY` or `ANTHROPIC_API_KEY` in `backend/.env`,
never committed) and the model chosen (`AI_MODEL`, Claude Opus 5.5, overridable with
`ANALYSIS_MODEL`). On Opus 5.5 thinking is always adaptive (set the effort) and forced
`tool_choice` is rejected. `createDeterministic` sends temperature 0 where the model accepts it
and reports whether it applied, so a run never claims a setting that was not in force.

## Setup notes

- `backend/.env` from `backend/.env.example`. Database defaults match `docker-compose.yml`, and
  everything else is optional for local work. Set `INGESTION_USER_AGENT` with a real contact
  before any harvest.
- `frontend/.env.development` from `frontend/.env.example`, with `VITE_API_BASE_URL=http://localhost:8000/api`.
  The frontend's `VITE_API_BASE_URL` and the backend's `ALLOWED_ORIGINS` must agree or every
  request fails CORS.
- Backend scripts: `dev` (tsx watch) · `build` (tsc → `dist/`) · `start` · `typecheck` · `ingest` ·
  `analyse` · `db:migrate`. Frontend: `dev` · `build` · `preview` · `typecheck`.
- The backend imports with explicit `.ts` extensions. That works because the tsconfig sets
  `allowImportingTsExtensions`, dev runs through `tsx`, and `rewriteRelativeImportExtensions`
  rewrites those specifiers to `.js` on build.
