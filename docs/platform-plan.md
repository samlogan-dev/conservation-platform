# Platform plan: from preview to a tool researchers rely on

Drafted 2 Dec 2026. This picks up where `researcher-preview-plan.md` ends and replaces its "Later"
section. The preview's feedback still comes first: each phase below ends with a check against
what invitees have said, and anything they contradict gets re-planned before it's built.

The aim in one line: **a researcher opens it with a species or a place in mind, sees what changed
and whether to believe it, and leaves with something they can cite.**

---

## 1. Who uses it and what for

Four working modes, in the order the product should serve them:

| Mode | Who | What they ask |
|---|---|---|
| **Portfolio** | Recovery teams, NGO ecologists | "I'm responsible for these 12 taxa. Did anything change, and is it real?" |
| **Place** | NRM, state agency and regional ecologists | "What's happening in my region, and where are the evidence gaps?" |
| **Evidence** | Anyone writing a recovery plan review, EPBC referral, SoE report or grant | "Give me a figure I can cite and defend, with its method and sources." |
| **Hygiene** | All of the above, before they trust anything | "Is this decline real, or did a data source stop uploading?" |

None of them start from "show me all 1,852 threatened taxa", and none of them think in terms of
the five insight types. The insights are the engine. Species and places are how people get in.

## 2. Design rules

1. **Organise by species and place.** The five insights become properties of a taxon or region
   (badges, sections, filters), not chapters of a report.
2. **Flags, not verdicts.** Nothing is ranked by threat, coloured by urgency or called a
   priority. "Signals that agree" is sorted by strength of evidence. The platform says "worth a
   look"; it never says "declining species" as a status.
3. **The caveat sits on the number.** Every row carries its own confidence and provenance badge.
   The site-wide caveats move to a slim status bar and the Methods page.
4. **Answer "is it real?" on every species page.** Dataset provenance and recording effort sit
   next to every trend.
5. **Everything is citable and pinned.** Every figure belongs to a published run with a
   permanent link. A figure cited in March still resolves after the April refresh.
6. **Corrections are data.** A practitioner's "this is wrong, because…" becomes structured input
   that changes what the platform shows next run.
7. **Nothing sensitive leaves the laptop.** Records, coordinates and observers stay local.
   Online there are only aggregates, insights and user state.

## 3. The site

### Navigation

`Home · Species · Places · Signals · Methods · Data & citation` plus search (⌘K) in the header.
`About` and `Feedback` go in the footer. The honours evaluation, run pages, baseline panels and
the "How it works" explainer move under **Methods → How this was evaluated**. "What the AI
analyst said" comes off the species page (`TaxonView.vue`) and goes there too.

### Home

A personal workspace for anyone with a watchlist. Anyone without one gets search and a national
snapshot. (Rows and figures below are illustrative.)

```
┌ ⌘K Search a species, bioregion, NRM region or state            Data to Sep 2026 · run 2026-09 ┐
│ Preview · recent records still arriving · not a listing assessment  [what this means]         │
├────────────────────────────────────────────────────────────────────────────────────────────────┤
│ MY WATCHLIST  12 taxa · 2 places                        [+ add] [paste a species list]         │
│ Taxon               Last record   AOO 10 km     Reporting rate   Signals         Confidence    │
│ Regent Honeyeater   Aug 2026      −18%          ▁▂▂▁ ↓           contraction     ✓ steady data │
│ Hastings R. Mouse   41 months     —             too few          silent  [new]   ⚠ source gap  │
│ …                                                                                              │
├───────────────────────────────┬───────────────────────────────┬────────────────────────────────┤
│ CHANGED SINCE LAST RUN        │ NEEDS YOUR EYES (3)           │ MY PLACES                      │
│ · X crossed 36 months silent  │ Silent flag on X              │ [bioregion map, shaded by      │
│ · Y reporting rate CI cleared │ [confirm] [explain] [wrong]   │  count of signals; click to    │
│ · 2 new bioregions for Z      │                               │  scope the whole page]         │
└───────────────────────────────┴───────────────────────────────┴────────────────────────────────┘
```

- **Changed since last run** shows only once there are two published runs (Phase E). It isn't
  shown empty.
- **Needs your eyes** lists flags on watchlisted taxa that nobody has reviewed yet.
- **Clicking a place on the map** scopes every panel to that place. It doesn't navigate away.
- **No home-page map ever shows notable records as points.** Places are shaded by counts.

New visitor: a large search box, "paste a species list to build a watchlist", then the national
snapshot (signal counts by type, a bioregion map, data currency).

### Species page (the dossier)

The centre of the product, in this order:

1. **Header:** names, EPBC status, evidence tier, follow button, "cite this", export.
2. **Signals:** each flag with its figure, interval, confidence badge, any practitioner reviews,
   and a link to its Methods section.
3. **Is it real?** Records per year stacked by the top contributing datasets, with a callout when
   most baseline records came from sources that have since stopped. Recording effort for the
   taxon's group over the same years.
4. **Where:** a 10 km map of retained, lost and gained cells between the windows, for taxa ALA
   doesn't list as sensitive. Sensitive-listed taxa get the bioregion map with a note saying why.
5. **By region:** a table of baseline against recent records per bioregion, plus NRM region and
   state.
6. **Taxon concept:** which ALA concepts this listing includes ("includes n records filed
   under *Phascolarctos cinereus* in Qld, NSW and ACT") and any curated name fixes.
7. **Reviews and comments** from practitioners.

### Places (IBRA bioregion, NRM region, state)

One page type with three region units. It shows the taxa recorded there and their signals, the
silent and data-poor taxa, a gap matrix (below), co-movement if any, and data currency for that
place. Reporting-rate, range and co-movement insights stay IBRA-based. NRM and state pages
re-cut records, silence and the gap matrix by their own boundaries, and link to the IBRA
insights that overlap.

### Signals (the old report)

One filterable list in place of five stacked sections. Its filters are signal type, taxon group,
status, place, confidence, reviewed or not, and "signals that agree". Sorting is by evidence
strength or name, never by threat. A **silent-threshold slider** (12–60 months) recomputes the
silent list in the browser from the published last-record dates, so researchers can see how
much hangs on the 36-month choice.

### Methods

One section per insight: definition, the run's parameters, caveats, and the reason codes
practitioners use when they say a flag is wrong. It absorbs "How it works" and "How this was
evaluated".

## 4. Tools

| Tool | What it does | Why researchers want it |
|---|---|---|
| **Watchlist** | Follow taxa and places. Import a list by pasting names or uploading a CSV, with name matching against ALA concepts and a review step for ambiguous names. | Portfolio and place modes in one click. Recovery plans already list their taxa. |
| **Signals that agree** | Taxa where at least two independent signals point the same way (range contraction, reporting-rate decline, regional or national silence, membership of a co-declining bioregion), the evidence tier is statistical, and there's no source-dropout warning. | Saves cross-checking five lists by hand, and is the strongest evidence the platform has. |
| **Flag reviews** | On any flag: confirm, explain (with a reason code) or mark wrong, plus a note. Reviews are visible to every user, attributed or not as the reviewer chooses, and carry forward across runs. | Turns local knowledge into something everyone sees and that fixes the method. |
| **Evidence pack** | For a taxon or place: CSV of every figure, a JSON metadata file (run, params version, DOI, dataset list and licences), and a print-ready one-page brief (browser print to PDF). | Drops straight into a recovery team agenda or a referral. |
| **Pinned citations** | Every page has a "cite this" with a permalink fixed to its run (`?run=2026-09`), plus a suggested citation including the corpus DOI. | Figures must stay checkable after the data moves on. |
| **Gap matrix** | Places × taxa, each cell showing last record year and evidence state, split into **unsurveyed** (little recording effort for the group there) and **surveyed but not found** (effort present, taxon absent). Exportable as a survey shortlist. | Where to spend field effort next season, which is a real decision people make. It uses the effort snapshots the platform already holds. |
| **Data bundle** | Every published run as tidy CSV files plus a `datapackage.json`, with a short R and Python snippet on the Data page. | Many ecologists will analyse in R and skip the UI. |
| **Monthly digest** | One email per user after each refresh: watchlist changes, new reviews on their taxa, data currency. | They won't remember to visit. It's the main reason to come back. |

## 5. Data architecture

### Three tiers, and what never goes online

| Tier | Contents | Size (2 Dec 2026) | Where |
|---|---|---|---|
| **Snapshots** | Frozen raw ALA responses: the source of truth | 764 MB per full download | Local, plus R2 `conservation-snapshots` |
| **Working corpus** | 2.1M records, coordinates, pseudonymised observers, PostGIS, the pipeline | 3.2 GB | **Local only** |
| **Published** | Aggregates, insights, taxa, 10 km cell status, per run | ~15 MB per run (~50 MB once Phases A–C land) | Supabase (Sydney) via Hyperdrive |
| **User state** | Watchlists, flag reviews, feedback | KBs | Supabase, in schemas a publish never touches |
| **Exports** | Data bundles per run | ~20 MB per run | R2 `conservation-exports/<run>/`, served by the Worker behind Access |

This is the right split, and it's mostly built already (`db/publish/build.sql`,
`scripts/push-to-supabase.sh`). The changes:

- **Publish by run, don't replace.** Every published table gets a `run_key` (the report month,
  e.g. `2026-09`). A new `portal.publications` table records each run's analysis run id, params
  version, corpus DOI and publish time. The push adds the new run in one transaction and drops
  runs older than 24 months. The API defaults to the latest run and accepts `?run=`. At
  ~50 MB a run, two years of history is about 1.2 GB. Supabase Pro covers that.
- **Stable flag keys.** `insight_type + taxon_concept_id + region` (notable records add the
  record's pseudonymous hash). Reviews and "changed since last run" both join on this key, never
  on `insight_id`, which changes every run.
- **User state lives apart.** A new `app` schema holds `watchlist_items` and `flag_reviews`,
  next to `feedback`. The publish script never touches these schemas, and the grants give
  `portal_reader` insert and update on them only.
- **Identity from Cloudflare Access.** The Worker verifies the `Cf-Access-Jwt-Assertion` header
  against the team's signing keys and uses the email as the user key. No login code, no
  passwords. `feedback.entries.access_email` already does this informally.
- **Exports are files, not queries.** The data bundle is built locally at publish time and
  uploaded to R2. Per-taxon evidence packs are small enough for the Worker to build on request.

### Monthly refresh

A single local runbook script (`scripts/monthly-refresh.sh`):

1. A full ALA bulk download from 2015 to the end of the month, with `--confirm-doi`. Use a full
   download, not a delta, because ALA changes old records (late uploads, corrections and
   re-identifications).
2. Freeze, upload the snapshot to R2, and keep the last three locally.
3. Adapt, analyse (`calculated`), `publish:build`, `publish:push`.
4. Build the data bundle and upload it to R2.
5. Digest: a dry run that shows Sam each email, then the send.

The digest runs as a CLI step at the end of the runbook, not on a Worker cron, so nothing is
sent until Sam has seen the run. Email goes through Resend on the platform's own domain.

The pipeline stays Postgres + PostGIS. A DuckDB rewrite would mean re-validating every insight
against the honours run for a speed-up that doesn't matter monthly. When the laptop becomes the
bottleneck (someone depends on the digest, or Sam is away for a refresh), run the same Docker
image as a scheduled container in Sydney, reading snapshots from R2.

## 6. Decisions made in this plan

| Decision | Reason |
|---|---|
| **10 km cell maps for taxa ALA doesn't list as sensitive; bioregion only for sensitive-listed taxa.** Use the 10 km grid, never
the 2 km one, so ALA's ~10 km blurring can't create false precision. Published as cell status only (retained, lost, gained), with no counts, dates or records. | Bioregions are too coarse to be ecologically useful, and the 10 km grid is already part of the method (`params.ts` `rangeChange.aooCoarseCellM`). ALA publicly serves these taxa's points more precisely than 10 km, so this reveals nothing new. Sensitive-listed taxa keep ALA's own protection. This amends principle 4 in `CLAUDE.md`, which gets updated when the map ships. |
| **Sensitive-listed taxa: notable records are computed but not published.** The species page says how many were withheld and why. | A far-out-of-range record of a sensitive taxon is exactly the information that harms it. |
| **"Signals that agree" is sorted by evidence, with no colour scale and no "priority" wording.** | Keeps the platform on the right side of "never read like a listing assessment". |
| **Source dropout is a confidence badge, not a filter.** Threshold: ≥50% of a taxon's baseline-window records from datasets with no records in the recent window. It lives in `params.ts`. | Researchers should see the flag and judge it. Hiding it would also hide real declines. |
| **NRM regions and states as extra place units.** Re-cuts of records, silence and gaps by those boundaries. The trend insights stay IBRA-based. | Practitioners report to NRM bodies and agencies. Re-running every insight per unit would multiply the method's surface for little gain. |
| **No on-demand re-analysis online.** Sensitivity (exclude managed populations, exclude citizen science, pre/post 2019–20 fires) ships later as precomputed variant runs, each with its own params version. The silent slider is the one exception, because it only re-filters published values. | Each variant is a method decision. Doing it online would need records online. |
| **No record-level or fine-cell cube online, ever.** | A cell × month × dataset count of 1 is one record, and small datasets can point to the observer. |
| **Print stylesheet for PDFs, not server-side rendering.** | Free, needs no infrastructure, and researchers already know print-to-PDF. |

## 7. Phases

Each phase ends with a feedback check: what have invitees said that changes the next phase?

### Phase A: Credibility (backend, during the preview)

The preview's first round of feedback will hit these. Fix them before the second.

1. **Bring ALA's sensitivity fields into the corpus.** The bulk download has them: 515,810 of
   2,108,546 records (24%) are flagged `sensitive` and generalised. The adapter drops
   `sensitive`, `dataGeneralizations` and `informationWithheld` because they were missing from
   the early koala/NSW pilot (`ingestion/sources/ala/adapter.ts:106`). Add the columns in a
   migration, map them in the adapter, and re-adapt offline from the snapshot.
2. **Use them.** Mark taxa as sensitive-listed in `corpus.taxa` when ALA flags their records.
   In `notableRecords.ts`, never measure distance from a generalised coordinate, and withhold
   notable records of sensitive-listed taxa from publishing. Bump the params version.
3. **Taxon concept mapping.** Add a curated `corpus.taxon_concept_map` (listed entity → ALA
   concepts, with an optional state filter for listings that cover particular populations).
   Start with the Koala, then the taxa where a listed concept has under 5% of its genus's
   records. Show the mapping on the species page.
4. **Dataset provenance.** Add `portal.taxon_dataset_years` (taxon, year, dataset, records),
   with the top datasets per taxon and the rest grouped as "other". Add the dropout measure
   and badge.
5. **Group recording effort by region and year** (`portal.region_group_effort`), from the
   effort snapshots. The gap matrix and the "is it real?" panel need it.

**Done when:** the Koala page shows its full record count with the concepts it includes, no
published notable record belongs to a sensitive-listed taxon, and every species page can show
which datasets its records came from.

**Status (2 Dec 2026):** items 1, 2, 4 and 5 are built and run locally (params `2026-12-02.4`,
run `9d8b2062`). 845 taxon × state pairs across 757 taxa are protected, 12 of 40 notable-record
findings are withheld, and 72 of the 524 taxa with at least 20 baseline records get the source
dropout warning. Item 3's mechanism is built and tested (migration 023). It needs the
`listing-members-koala-2015-2026-09` download before the Koala count changes. Found on the way:
the 1 Dec rebuild had lost every managed-population rule (fixed by migration 024).

### Phase B: Structure (backend)

1. Run-keyed publishing, `portal.publications`, retention, and `?run=` in the API.
2. Stable flag keys on insights.
3. The `app` schema: `watchlist_items`, `flag_reviews` (flag key, run seen, verdict, reason
   code, note, reviewer email, show name or not).
4. Access JWT verification in the Worker, and the `/api/me` routes for watchlist and reviews.
5. Turn reason codes into fixes: a weekly look at "wrong" and "explain" reviews, each closed
   by a curated change (managed-population list, concept map, name override, dataset note) or a
   params change.

**Done when:** two runs can sit side by side in the hosted database, a review made against run
2026-09 still shows against the same flag in a test run 2026-10, and nothing under `app` or
`feedback` changes on a push.

### Phase C: The researcher workspace (site)

1. New navigation, with the honours pages moved under Methods.
2. Home: watchlist table, needs your eyes, my places map with click-to-scope, and the
   new-visitor version.
3. Watchlist with paste and CSV import and name matching.
4. Species dossier in the order in section 3, including the 10 km map and provenance chart.
5. Places: IBRA, NRM and state. Fetch the NRM region boundaries once from data.gov.au through
   the CLI, under the polite-harvesting rules.
6. Signals list with filters, "signals that agree" and the silent slider.
7. Confidence badges on every row. Collapse the "Read these first" box to the status bar.

**Done when:** a new invitee can build a watchlist from a pasted list of ten names in under two
minutes, and for any flag can see its evidence, its provenance, and what other practitioners
said about it.

### Phase D: Take it away

1. "Cite this" and pinned permalinks on every page.
2. Evidence pack (CSV + JSON + print brief) for taxa and places.
3. Data bundle per run on R2, with the R and Python snippets on the Data page.
4. Gap matrix with the unsurveyed / surveyed-but-not-found split and a shortlist export.

**Done when:** someone can go from a species page to a cited figure in a document in under a
minute, and re-fetch exactly that figure later from its link.

### Phase E: Living data

1. `scripts/monthly-refresh.sh` as in section 5. First refresh: the October 2026 report month.
2. "Changed since last run" on home, species and place pages.
3. Monthly digest with dry run.
4. The preview banner changes from "frozen" to "updated monthly, last run …".

**Done when:** two consecutive monthly runs have been published from the script, the diff is
visible on the site, and the digest has gone to the invitees.

### Phase F: Depth

Only what feedback asks for, most likely:

- An annual reporting-rate series with intervals, shown only where yearly counts support it
  (minimum records per year in `params.ts`).
- Precomputed variant runs (without managed populations, agency surveys only).
- Fire-scar and protected-area overlays on place and species maps.

### Later

- Open access and real accounts, once the method has survived researcher review.
- More sources (state atlases, iNaturalist) through the existing source contract.
- **Compare with my data**, entirely in the browser: a researcher drops in their own CSV, and
  it's compared with the published aggregates on their machine without being uploaded.
- "Ask the corpus": the AI arm as a constrained question tool that shows its SQL, run against
  the published aggregates rather than records. The honours evaluation is the evidence for how
  far to trust it.
- Moving the monthly compute off the laptop (section 5).
- Commercial use only after checking dataset licences: some ALA datasets are non-commercial, and
  the data bundle would have to filter or label them.

## 8. Not building, and why

- **A national threat ranking or priority score.** It would read as a listing assessment.
- **Real-time or "days ago" alerts.** ALA records arrive months late. A monthly cadence is
  honest.
- **Records, points or fine cells online**, including behind a login.
- **User uploads to the server.** Licensing and privacy. "Compare with my data" stays in the
  browser.
- **A DuckDB or warehouse rewrite of the pipeline.** No user benefit at a monthly cadence.
