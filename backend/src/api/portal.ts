import { Hono, type Context } from "hono";
import { db } from "../db/portalDb.ts";

/**
 * Read-only routes behind the portal. Everything served is an aggregate or an insight — never a
 * record's coordinates (ethics pillar 4) and never observer fields (pillar 2). Insights carry their
 * corpus DOI through /summary so the portal can attribute the data (pillar 3).
 *
 *   GET /api/summary[?run=]            the report's run, corpus facts, and insight counts
 *   GET /api/insights?...              one run's insights, filtered, sorted, paged
 *   GET /api/regions[?run=]            IBRA regions: co-movement figures and insight counts
 *   GET /api/regions/:region/effort    recording effort in a bioregion by taxon group and year
 *   GET /api/taxa/:id[?run=]           a taxon: its insights in the run, AI insights naming it, its
 *                                      dataset provenance, the states ALA protects it in, how many
 *                                      notable records were withheld, and any listing-concept members
 *   GET /api/runs                      every analysis run, AI runs with their latest score
 *   GET /api/runs/:id                  one run, with its comparison (AI runs)
 *   GET /api/queries?ids=1,2           the SQL behind an AI insight, as logged
 *   GET /api/baseline[?run=]           the manual route to the run's insights, against the platform
 *   GET /api/geo/regions               IBRA 7 outlines as GeoJSON, simplified for national maps
 *   GET /api/currency                  threatened records per month, to show how far recent months lag
 *   GET /api/taxon-series/:id[?run=]   a taxon's records per year and per bioregion in the run's windows
 *   GET /api/search?q=                 taxa and bioregions by name, for the header search
 *   GET /api/species?...               every threatened taxon, filtered, sorted, paged
 *   GET /api/datasets[?limit=]         contributing datasets by analysable record count
 *   POST /api/feedback                 a researcher's comment (the only write)
 *
 * `/insights?format=csv` returns the same rows as a CSV download, citation in `#` comment lines.
 *
 * Corpus-derived figures come from the `portal` schema (db/publish/build.sql): aggregates built
 * from the corpus, so the hosted database never holds a record.
 *
 * `run` defaults to the latest completed calculated run that computed all five insights.
 */
export const portal = new Hono();

const CORPUS_DOI = "10.26197/ala.40eee344-07ce-48d2-9ec2-be39574ff4c7";
const UUID = /^[0-9a-f-]{36}$/i;

async function resolveRun(run: string | undefined): Promise<string> {
  if (run && UUID.test(run)) return run;
  const { rows } = await db().query<{ run_id: string }>(
    `select run_id from analysis.runs
     where arm = 'calculated' and status = 'done' and params->'insights' @> '["1","2","3","4","5"]'
     order by started_at desc limit 1`,
  );
  if (!rows[0]) throw new Error("no completed calculated run with all five insights");
  return rows[0].run_id;
}

const INSIGHT_COLUMNS = `
  i.insight_id::int, i.insight_type, i.taxon_concept_id, t.scientific_name, t.vernacular_name, t.national_status,
  t.kingdom, t.taxon_class, i.region, i.period_start::text, i.period_end::text, i.figures, i.confidence, i.summary,
  i.query_ids::int[], i.related_taxa`;

/** Sort keys the client may ask for, each a fixed SQL expression — never interpolated input. */
const SORTS: Record<string, string> = {
  default: "i.insight_id",
  baseline_annual_mean: "(i.figures->>'baseline_annual_mean')::float desc nulls last",
  baseline_records: "(i.figures->>'baseline_records')::float desc nulls last",
  records_since_2015: "(i.figures->>'records_since_2015')::float asc nulls last",
  aoo_change: "(i.figures->'aoo_10km_km2'->>'change')::float asc nulls last",
  // Contractions a practitioner should look at first: those mostly carried by sources that stopped
  // recording the taxon (a compilation ending, a survey wound up) go last.
  aoo_change_reliable:
    "coalesce((i.confidence->>'baseline_share_from_sources_no_longer_recording')::float, 0) >= 0.5, (i.figures->'aoo_10km_km2'->>'change')::float asc nulls last",
  aoo_change_desc: "(i.figures->'aoo_10km_km2'->>'change')::float desc nulls last",
  detection_ratio: "(i.figures->>'detection_ratio')::float asc nulls last",
  detection_ratio_desc: "(i.figures->>'detection_ratio')::float desc nulls last",
  p_decline: "(i.figures->>'p_decline')::float asc nulls last",
  p_increase: "(i.figures->>'p_increase')::float asc nulls last",
  distance: "(i.figures->>'max_distance_to_prior_km')::float desc nulls last",
  name: "coalesce(t.vernacular_name, t.scientific_name, i.region)",
};

const corpusFacts = () => db().query(`select analysable_records, taxa, statistical_tier, datasets, latest_record from portal.corpus_facts`);

portal.get("/summary", async (c) => {
  const runId = await resolveRun(c.req.query("run"));
  const [run, counts, corpus] = await Promise.all([
    db().query(
      `select run_id, arm, params, params->>'version' as params_version, params->>'reportMonth' as report_month,
              params->'baseline' as baseline, params->'rangeChange'->'baselineWindow' as window_baseline,
              params->'rangeChange'->'recentWindow' as window_recent, corpus, started_at, finished_at
       from analysis.runs where run_id = $1`,
      [runId],
    ),
    db().query(
      `select insight_type, (region is null) as national,
              coalesce(figures->>'kind', figures->>'flag', 'none') as label, count(*)::int as n
       from analysis.insights where run_id = $1 group by 1, 2, 3 order by 1, 2, 3`,
      [runId],
    ),
    corpusFacts(),
  ]);
  return c.json({ run: run.rows[0], counts: counts.rows, corpus: { ...corpus.rows[0], doi: CORPUS_DOI } });
});

portal.get("/insights", async (c) => {
  const q = c.req.query();
  const runId = await resolveRun(q.run);
  const where = ["i.run_id = $1"];
  const args: unknown[] = [runId];
  // One value per call; every "?" in the fragment refers to it.
  const add = (sql: string, value: unknown) => {
    args.push(value);
    where.push(sql.replaceAll("?", `$${args.length}`));
  };
  if (q.type) add("i.insight_type = ?", q.type);
  if (q.label) add("coalesce(i.figures->>'kind', i.figures->>'flag', 'none') = ?", q.label);
  if (q.flagged === "true") where.push("coalesce(i.figures->>'kind', i.figures->>'flag') is not null");
  if (q.region === "national") where.push("i.region is null");
  else if (q.region === "regional") where.push("i.region is not null");
  else if (q.region) add("i.region = ?", q.region);
  if (q.taxon) add("(i.taxon_concept_id = ? or i.related_taxa @> array[?]::text[])", q.taxon);
  if (q.group) add(
    `(case when t.kingdom = 'Plantae' then 'plants' when t.taxon_class = 'Aves' then 'birds'
           when t.taxon_class = 'Mammalia' then 'mammals' when t.taxon_class = 'Reptilia' then 'reptiles'
           when t.taxon_class = 'Amphibia' then 'amphibians' else 'other' end) = ?`, q.group);
  if (q.q) add("(t.vernacular_name ilike ? or t.scientific_name ilike ? or i.region ilike ?)", likePattern(q.q));
  const order = SORTS[q.sort ?? "default"] ?? SORTS.default;
  const csv = q.format === "csv";
  const limit = csv ? 5000 : Math.min(Number(q.limit) || 50, 500);
  const offset = Math.max(Number(q.offset) || 0, 0);
  const from = `from analysis.insights i left join corpus.taxa t using (taxon_concept_id) where ${where.join(" and ")}`;
  const [items, total] = await Promise.all([
    db().query(`select ${INSIGHT_COLUMNS} ${from} order by ${order}, i.insight_id limit ${limit} offset ${offset}`, args),
    db().query<{ n: number }>(`select count(*)::int as n ${from}`, args),
  ]);
  if (csv) return insightsCsv(c, runId, q, items.rows);
  return c.json({ run: runId, total: total.rows[0]!.n, items: items.rows });
});

/** Recording effort in a bioregion by taxon group and year (portal.region_group_effort). */
portal.get("/regions/:region/effort", async (c) => {
  const { rows } = await db().query(
    `select taxon_group, year, records::int, cells from portal.region_group_effort
     where region = $1 order by taxon_group, year`,
    [c.req.param("region")],
  );
  return c.json({ region: c.req.param("region"), effort: rows });
});

portal.get("/regions", async (c) => {
  const runId = await resolveRun(c.req.query("run"));
  const { rows } = await db().query(
    `select r.region, cm.figures as co_movement, r.insights, r.silences, r.notable, r.rate_flags
     from (select region, count(*)::int as insights,
                  count(*) filter (where figures->>'kind' = 'regional_silence')::int as silences,
                  count(*) filter (where insight_type = 'notable_record')::int as notable,
                  count(*) filter (where insight_type = 'reporting_rate' and figures->>'flag' is not null)::int as rate_flags
           from analysis.insights where run_id = $1 and region is not null group by region) r
     left join analysis.insights cm on cm.run_id = $1 and cm.insight_type = 'co_movement' and cm.region = r.region
     order by r.region`,
    [runId],
  );
  return c.json({ run: runId, regions: rows });
});

portal.get("/baseline", async (c) => {
  const runId = await resolveRun(c.req.query("run"));
  const { rows } = await db().query(
    `select baseline_id::int, calculated_run_id, model_version, steps, totals, platform, created_at
     from analysis.manual_baselines where calculated_run_id = $1 order by baseline_id desc limit 1`,
    [runId],
  );
  return c.json({ run: runId, baseline: rows[0] ?? null });
});

portal.get("/geo/regions", async (c) => {
  const { rows } = await db().query<{ geojson: string }>(`select geojson from portal.region_geojson`);
  c.header("Content-Type", "application/json");
  c.header("Cache-Control", "public, max-age=86400");
  return c.body(rows[0]?.geojson ?? '{"type":"FeatureCollection","features":[]}');
});

portal.get("/currency", async (c) => {
  const { rows } = await db().query(`select month, records, wild, datasets from portal.currency order by month`);
  return c.json({ months: rows });
});

portal.get("/taxon-series/:id{.+}", async (c) => {
  const id = c.req.param("id");
  const runId = await resolveRun(c.req.query("run"));
  const { rows: runRows } = await db().query<{ b: { start: string; end: string }; r: { start: string; end: string } }>(
    `select params->'rangeChange'->'baselineWindow' as b, params->'rangeChange'->'recentWindow' as r
     from analysis.runs where run_id = $1`,
    [runId],
  );
  const w = runRows[0];
  if (!w?.b || !w.r) return c.json({ error: "run has no windows" }, 404);
  // Windows are whole calendar years (params.ts), so per-year aggregates sum to them exactly.
  const [years, regions] = await Promise.all([
    db().query(
      `select year, records, wild, datasets from portal.taxon_years where taxon_concept_id = $1 order by year`,
      [id],
    ),
    // Wild records only, as range change and reporting rate count them. Region counts, never points.
    db().query(
      `select region,
              coalesce(sum(wild) filter (where year between extract(year from $2::date) and extract(year from $3::date)), 0)::int as baseline,
              coalesce(sum(wild) filter (where year between extract(year from $4::date) and extract(year from $5::date)), 0)::int as recent,
              sum(wild)::int as since_2015
       from portal.taxon_region_years where taxon_concept_id = $1
       group by 1 order by 1`,
      [id, w.b.start, w.b.end, w.r.start, w.r.end],
    ),
  ]);
  return c.json({ run: runId, windows: { baseline: w.b, recent: w.r }, years: years.rows, regions: regions.rows });
});

portal.get("/taxa/:id{.+}", async (c) => {
  const id = c.req.param("id");
  const runId = await resolveRun(c.req.query("run"));
  const [taxon, insights, ai] = await Promise.all([
    db().query(
      `select t.*, tt.records_since_2015::int, tt.last_record_day::text, tt.statistical_tier
       from corpus.taxa t left join portal.taxon_tiers tt using (taxon_concept_id) where t.taxon_concept_id = $1`,
      [id],
    ),
    db().query(
      `select ${INSIGHT_COLUMNS} from analysis.insights i left join corpus.taxa t using (taxon_concept_id)
       where i.run_id = $1 and (i.taxon_concept_id = $2 or i.related_taxa @> array[$2]::text[])
       order by i.insight_type, i.region nulls first`,
      [runId, id],
    ),
    db().query(
      `select i.insight_id::int, i.run_id, r.brief, r.prompt_version, i.insight_type, i.region, i.summary, i.figures->>'category' as category
       from analysis.insights i join analysis.runs r using (run_id)
       where r.arm = 'ai' and r.status = 'done' and (i.taxon_concept_id = $1 or i.related_taxa @> array[$1]::text[])
       order by r.started_at desc limit 50`,
      [id],
    ),
  ]);
  if (!taxon.rows[0]) return c.json({ error: "unknown taxon" }, 404);
  // Is it real, and is it protected? (Phase A, db/publish/build.sql)
  const [provenance, datasetYears, sensitivity, withheld, members] = await Promise.all([
    db().query(`select * from portal.taxon_provenance where taxon_concept_id = $1`, [id]),
    db().query(
      `select y.year, y.data_resource_uid, d.name, d.kind, y.records, y.wild
       from portal.taxon_dataset_years y left join portal.datasets d using (data_resource_uid)
       where y.taxon_concept_id = $1 order by y.year, y.records desc`,
      [id],
    ),
    db().query(`select states, flagged_records from portal.taxon_sensitivity where taxon_concept_id = $1`, [id]),
    db().query(`select findings, records from portal.withheld_notable_records where run_id = $1 and taxon_concept_id = $2`, [runId, id]),
    db().query(
      `select member_scientific_name, state_province, note, records from portal.taxon_concept_members
       where taxon_concept_id = $1 order by state_province`,
      [id],
    ),
  ]);
  return c.json({
    run: runId,
    taxon: taxon.rows[0],
    insights: insights.rows,
    ai_insights: ai.rows,
    provenance: provenance.rows[0] ?? null,
    dataset_years: datasetYears.rows,
    sensitivity: sensitivity.rows[0] ?? null,
    withheld_notable_records: withheld.rows[0] ?? null,
    concept_members: members.rows,
  });
});

portal.get("/runs", async (c) => {
  const { rows } = await db().query(
    `select r.run_id, r.arm, r.brief, r.model, r.prompt_version, r.params->>'version' as params_version, r.status,
            r.started_at, r.finished_at, r.usage, r.error,
            (select count(*)::int from analysis.insights i where i.run_id = r.run_id) as insights,
            cmp.summary as score, cmp.calculated_run_id, cmp.scorer_version
     from analysis.runs r
     left join lateral (select summary, calculated_run_id, scorer_version from analysis.comparisons c
                        where c.ai_run_id = r.run_id order by c.comparison_id desc limit 1) cmp on true
     order by r.started_at desc`,
  );
  return c.json({ runs: rows });
});

portal.get("/runs/:id", async (c) => {
  const id = c.req.param("id");
  if (!UUID.test(id)) return c.json({ error: "bad run id" }, 400);
  const [run, comparison] = await Promise.all([
    db().query(
      `select run_id, arm, brief, model, prompt_version, params, corpus, status, started_at, finished_at, usage, error
       from analysis.runs where run_id = $1`,
      [id],
    ),
    db().query(
      `select summary, details->'grounding' as ungrounded, details->'discovery' as discovery, calculated_run_id, scorer_version, created_at
       from analysis.comparisons where ai_run_id = $1 order by comparison_id desc limit 1`,
      [id],
    ),
  ]);
  if (!run.rows[0]) return c.json({ error: "unknown run" }, 404);
  return c.json({ run: run.rows[0], comparison: comparison.rows[0] ?? null });
});

portal.get("/queries", async (c) => {
  const ids = (c.req.query("ids") ?? "").split(",").map(Number).filter(Number.isInteger).slice(0, 50);
  if (!ids.length) return c.json({ queries: [] });
  const { rows } = await db().query(
    `select query_id::int, run_id, sql, row_count, truncated, error, duration_ms, executed_at
     from analysis.ai_queries where query_id = any($1::bigint[]) order by query_id`,
    [ids],
  );
  return c.json({ queries: rows });
});

/** A user's text as an ILIKE pattern, with its own % and _ taken literally. */
const likePattern = (text: string, prefix = false) =>
  `${prefix ? "" : "%"}${text.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;

const GROUP_SQL = `(case when t.kingdom = 'Plantae' then 'plants' when t.taxon_class = 'Aves' then 'birds'
  when t.taxon_class = 'Mammalia' then 'mammals' when t.taxon_class = 'Reptilia' then 'reptiles'
  when t.taxon_class = 'Amphibia' then 'amphibians' else 'other' end)`;

/** Per-taxon insight counts in a run: all insights, and those carrying a kind or flag. */
const TAXON_COUNTS = `select taxon_concept_id, count(*)::int as insights,
    count(*) filter (where coalesce(figures->>'kind', figures->>'flag') is not null)::int as flags
  from analysis.insights where run_id = $1 and taxon_concept_id is not null group by 1`;

const TAXON_COLUMNS = `t.taxon_concept_id, t.scientific_name, t.vernacular_name, t.national_status, t.kingdom, t.taxon_class,
  coalesce(tt.records_since_2015, 0)::int as records_since_2015, coalesce(n.insights, 0)::int as insights,
  coalesce(n.flags, 0)::int as flags`;

portal.get("/search", async (c) => {
  const q = (c.req.query("q") ?? "").trim().slice(0, 100);
  if (q.length < 2) return c.json({ taxa: [], regions: [] });
  const runId = await resolveRun(c.req.query("run"));
  const [taxa, regions] = await Promise.all([
    db().query(
      `with n as (${TAXON_COUNTS})
       select ${TAXON_COLUMNS}
       from corpus.taxa t left join portal.taxon_tiers tt using (taxon_concept_id) left join n using (taxon_concept_id)
       where t.vernacular_name ilike $2 or t.scientific_name ilike $2
       order by (t.vernacular_name ilike $3 or t.scientific_name ilike $3) desc, tt.records_since_2015 desc nulls last
       limit 10`,
      [runId, likePattern(q), likePattern(q, true)],
    ),
    db().query(
      `select r.region, (select count(*)::int from analysis.insights i where i.run_id = $1 and i.region = r.region) as insights
       from portal.regions r where r.region ilike $2 order by (r.region ilike $3) desc, r.region limit 5`,
      [runId, likePattern(q), likePattern(q, true)],
    ),
  ]);
  return c.json({ taxa: taxa.rows, regions: regions.rows });
});

const SPECIES_SORTS: Record<string, string> = {
  name: "coalesce(t.vernacular_name, t.scientific_name)",
  records: "tt.records_since_2015 desc nulls last",
  insights: "n.insights desc nulls last",
};

portal.get("/species", async (c) => {
  const q = c.req.query();
  const runId = await resolveRun(q.run);
  const where = ["true"];
  const args: unknown[] = [runId];
  const add = (sql: string, value: unknown) => {
    args.push(value);
    where.push(sql.replaceAll("?", `$${args.length}`));
  };
  if (q.q?.trim()) add("(t.vernacular_name ilike ? or t.scientific_name ilike ?)", likePattern(q.q.trim().slice(0, 100)));
  if (q.group) add(`${GROUP_SQL} = ?`, q.group);
  if (q.status) add("t.national_status = ?", q.status);
  if (q.flagged === "true") where.push("coalesce(n.flags, 0) > 0");
  const order = SPECIES_SORTS[q.sort ?? "name"] ?? SPECIES_SORTS.name;
  const limit = Math.min(Number(q.limit) || 50, 500);
  const offset = Math.max(Number(q.offset) || 0, 0);
  const from = `from corpus.taxa t left join portal.taxon_tiers tt using (taxon_concept_id) left join n using (taxon_concept_id)
    where ${where.join(" and ")}`;
  const [items, total, statuses] = await Promise.all([
    db().query(`with n as (${TAXON_COUNTS}) select ${TAXON_COLUMNS} ${from} order by ${order}, t.taxon_concept_id limit ${limit} offset ${offset}`, args),
    db().query<{ n: number }>(`with n as (${TAXON_COUNTS}) select count(*)::int as n ${from}`, args),
    db().query(`select national_status as status, count(*)::int as taxa from corpus.taxa where national_status is not null group by 1 order by 2 desc`),
  ]);
  return c.json({ run: runId, total: total.rows[0]!.n, items: items.rows, statuses: statuses.rows });
});

portal.get("/datasets", async (c) => {
  const limit = Math.min(Number(c.req.query("limit")) || 50, 500);
  const [items, total] = await Promise.all([
    db().query(`select data_resource_uid, name, kind, records from portal.datasets order by records desc limit ${limit}`),
    db().query<{ n: number }>(`select count(*)::int as n from portal.datasets`),
  ]);
  return c.json({ total: total.rows[0]!.n, items: items.rows });
});

// --- Feedback -------------------------------------------------------------------------------

const FEEDBACK_KINDS = new Set(["wrong", "missing", "useful", "other"]);
const PER_CLIENT_PER_HOUR = 20;
const ALL_PER_HOUR = 500;

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** An optional string field: trimmed, empty → null, too long → error. */
function optional(body: Record<string, unknown>, key: string, max: number): string | null {
  const v = body[key];
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") throw new Error(`${key} must be text`);
  const t = v.trim();
  if (t.length > max) throw new Error(`${key} is too long (max ${max} characters)`);
  return t || null;
}

portal.post("/feedback", async (c) => {
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "expected a JSON body" }, 400);
  }
  let entry: Record<string, unknown>;
  try {
    const kind = String(body.kind ?? "");
    if (!FEEDBACK_KINDS.has(kind)) throw new Error("kind must be one of wrong, missing, useful, other");
    const comment = optional(body, "comment", 5000);
    if (!comment) throw new Error("comment is required");
    const insightId = body.insight_id === undefined || body.insight_id === null ? null : Number(body.insight_id);
    if (insightId !== null && !Number.isInteger(insightId)) throw new Error("insight_id must be an integer");
    const email = optional(body, "email", 320);
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("email doesn't look like an email address");
    entry = {
      kind,
      comment,
      page: optional(body, "page", 500) ?? "/",
      insight_id: insightId,
      taxon_concept_id: optional(body, "taxon_concept_id", 300),
      region: optional(body, "region", 200),
      name: optional(body, "name", 200),
      email,
      affiliation: optional(body, "affiliation", 300),
    };
  } catch (error) {
    return c.json({ error: (error as Error).message }, 400);
  }

  const ip = c.req.header("cf-connecting-ip") ?? c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const clientHash = await sha256(`${process.env.FEEDBACK_SALT ?? "local-feedback-salt"}:${ip}`);
  const { rows: recent } = await db().query<{ mine: number; all: number }>(
    `select count(*) filter (where client_hash = $1)::int as mine, count(*)::int as all
     from feedback.entries where created_at > now() - interval '1 hour'`,
    [clientHash],
  );
  if (recent[0]!.mine >= PER_CLIENT_PER_HOUR || recent[0]!.all >= ALL_PER_HOUR) {
    return c.json({ error: "Too much feedback in the last hour. Please try again later." }, 429);
  }

  let runId: string | null = null;
  try {
    runId = await resolveRun(undefined);
  } catch {
    // No run yet: feedback is still worth keeping.
  }
  const { rows } = await db().query<{ entry_id: string }>(
    `insert into feedback.entries
       (kind, comment, page, insight_id, taxon_concept_id, region, name, email, affiliation, access_email, client_hash, run_id, user_agent)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) returning entry_id`,
    [
      entry.kind, entry.comment, entry.page, entry.insight_id, entry.taxon_concept_id, entry.region,
      entry.name, entry.email, entry.affiliation,
      c.req.header("cf-access-authenticated-user-email")?.slice(0, 320) ?? null,
      clientHash, runId, c.req.header("user-agent")?.slice(0, 500) ?? null,
    ],
  );
  return c.json({ ok: true, id: Number(rows[0]!.entry_id) }, 201);
});

// --- CSV export -------------------------------------------------------------------------------

const csvCell = (v: unknown): string => {
  if (v === null || v === undefined) return "";
  const text = typeof v === "object" ? JSON.stringify(v) : String(v);
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

const CSV_COLUMNS = [
  "insight_id", "insight_type", "label", "scientific_name", "vernacular_name", "national_status", "taxon_concept_id",
  "region", "period_start", "period_end", "summary", "figures", "confidence",
] as const;

async function insightsCsv(c: Context, runId: string, q: Record<string, string>, rows: Record<string, unknown>[]) {
  const { rows: runRows } = await db().query<{ v: string | null }>(
    `select params->>'version' as v from analysis.runs where run_id = $1`,
    [runId],
  );
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Australia/Sydney" });
  const filters = Object.entries(q)
    .filter(([k]) => !["format", "limit", "offset"].includes(k))
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
  const lines = [
    "# Field Ledger (fieldledger.au), researcher preview",
    `# Calculated run ${runId}, parameters ${runRows[0]?.v ?? "unknown"}${filters ? `; filters: ${filters}` : ""}`,
    `# Data: Atlas of Living Australia occurrence download, https://doi.org/${CORPUS_DOI} (records to 30 Sep 2026)`,
    "# Contributing datasets carry their own licences; check them before reuse. Figures are flags to investigate, not listing assessments.",
    `# Exported ${today}; ${rows.length} rows${rows.length === 5000 ? " (capped at 5000)" : ""}`,
    CSV_COLUMNS.join(","),
    ...rows.map((r) =>
      CSV_COLUMNS.map((col) => {
        if (col === "label") {
          const f = r.figures as Record<string, unknown> | null;
          return csvCell(f?.kind ?? f?.flag ?? null);
        }
        return csvCell(r[col]);
      }).join(","),
    ),
  ];
  const name = `insights-${(q.type ?? "all").replace(/[^a-z_]/gi, "")}-${today}.csv`;
  c.header("Content-Type", "text/csv; charset=utf-8");
  c.header("Content-Disposition", `attachment; filename="${name}"`);
  return c.body(`${lines.join("\n")}\n`);
}

portal.onError((error, c) => {
  console.error(error);
  return c.json({ error: error.message }, 500);
});
