import { parse } from "csv-parse/sync";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { db } from "../../db/pool.ts";
import { INGESTION } from "../../ingestion/config/ingestion.ts";
import { BRIEFS, type Brief, briefText, promptHash, systemPrompt, tools } from "../ai/prompt.ts";
import { SCORER_VERSION, scoreRun } from "./score.ts";

/**
 * Pools every AI run made under the current prompt for each brief — runs are pooled by promptHash,
 * not PROMPT_VERSION, so a version bump that leaves a brief's text unchanged does not split it —
 * and reports what the evaluation design asks for across runs:
 *
 *  - per-run measures (discovery recall, figure and flag agreement) as a mean with a t interval
 *    over runs, because the runs, not the findings, are the independent units: the same findings
 *    are scored in every run;
 *  - grounding and coverage as pooled proportions with Wilson intervals;
 *  - differences between briefs in recall, with Welch intervals;
 *  - consistency as pairwise Jaccard similarity of the taxa runs report;
 *  - hand adjudication, read from two sheets in data/evaluation that this command writes and
 *    preserves: adjudication.csv (a sample of insights beyond the calculated arm, verdict
 *    supported | plausible | wrong) and ungrounded.csv (every number the scorer could not ground,
 *    verdict derived — arithmetic on cited results the scorer does not try, such as a total over
 *    some rows; uncited — returned by another query of the same run; rounding; or unsupported —
 *    returned by no query of the run: a fabrication).
 *
 * Runs not yet scored against the calculated run under the current SCORER_VERSION are scored first.
 */
const EVAL_DIR = path.resolve(process.cwd(), INGESTION.dataDir, "evaluation");
/** Insights per brief taken into the adjudication sample, in a fixed pseudo-random order. */
export const ADJUDICATION_SAMPLE_PER_BRIEF = 30;

const T95: Record<number, number> = { 1: 12.706, 2: 4.303, 3: 3.182, 4: 2.776, 5: 2.571, 6: 2.447, 7: 2.365, 8: 2.306, 9: 2.262, 10: 2.228 };
const t95 = (df: number) => T95[Math.round(df)] ?? (df > 10 ? 2.1 : 12.706);
const r3 = (x: number) => Number(x.toFixed(3));

function meanCi(xs: number[]): { mean: number; ci95: [number, number] | null; min: number; max: number; n: number } {
  const n = xs.length;
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : 0;
  const h = n > 1 ? t95(n - 1) * sd / Math.sqrt(n) : null;
  return { mean: r3(mean), ci95: h === null ? null : [r3(mean - h), r3(mean + h)], min: r3(Math.min(...xs)), max: r3(Math.max(...xs)), n };
}

function wilson(k: number, n: number): { k: number; n: number; p: number | null; ci95: [number, number] | null } {
  if (!n) return { k, n, p: null, ci95: null };
  const z = 1.96, p = k / n, d = 1 + z * z / n;
  const c = (p + z * z / (2 * n)) / d, h = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / d;
  return { k, n, p: r3(p), ci95: [r3(c - h), r3(c + h)] };
}

/** Welch interval for the difference of two run-level means. */
function welch(a: number[], b: number[]): { diff: number; ci95: [number, number] | null } {
  const m = (x: number[]) => x.reduce((s, v) => s + v, 0) / x.length;
  const v = (x: number[]) => x.reduce((s, y) => s + (y - m(x)) ** 2, 0) / (x.length - 1);
  const diff = m(a) - m(b);
  if (a.length < 2 || b.length < 2) return { diff: r3(diff), ci95: null };
  const se2a = v(a) / a.length, se2b = v(b) / b.length, se = Math.sqrt(se2a + se2b);
  const df = (se2a + se2b) ** 2 / (se2a ** 2 / (a.length - 1) + se2b ** 2 / (b.length - 1) || 1);
  return { diff: r3(diff), ci95: [r3(diff - t95(df) * se), r3(diff + t95(df) * se)] };
}

const jaccard = (a: Set<string>, b: Set<string>) => {
  const inter = [...a].filter((x) => b.has(x)).length;
  const union = new Set([...a, ...b]).size;
  return union ? inter / union : 1;
};

function csvLine(values: unknown[]): string {
  return values.map((v) => {
    const s = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(",");
}

async function readSheet(file: string): Promise<Record<string, string>[]> {
  return existsSync(file) ? parse(await readFile(file, "utf8"), { columns: true, skip_empty_lines: true }) : [];
}

/** Write a sheet, carrying over the hand-entered columns of rows already in it (matched on `key`). */
async function writeSheet(file: string, header: string[], rows: Record<string, unknown>[], key: (r: Record<string, unknown>) => string, kept: string[]): Promise<void> {
  const previous = new Map((await readSheet(file)).map((r) => [key(r), r]));
  const out = rows.map((r) => {
    const p = previous.get(key(r));
    return { ...r, ...Object.fromEntries(kept.map((k) => [k, p?.[k] ?? ""])) };
  });
  await writeFile(file, [header.join(","), ...out.map((r) => csvLine(header.map((h) => r[h])))].join("\n") + "\n");
}

interface RunRow { run_id: string; brief: Brief; prompt_version: string; params: { promptHash?: string }; usage: { estimatedCostUsd?: number; turns?: number } | null }

export async function summarise(calculatedRunId: string): Promise<Record<string, unknown>> {
  const system = await systemPrompt();
  const current = Object.fromEntries(BRIEFS.map((b) => [b, promptHash(system, tools(b), briefText(b))])) as Record<Brief, string>;

  const { rows: allRuns } = await db().query<RunRow>(
    "select run_id, brief, prompt_version, params, usage from analysis.runs where arm = 'ai' and status = 'done' order by started_at",
  );
  const runs: RunRow[] = [];
  for (const r of allRuns) {
    let hash = r.params.promptHash;
    const transcript = path.resolve(process.cwd(), INGESTION.dataDir, "ai-runs", `${r.run_id}.json`);
    if (!hash && existsSync(transcript)) {
      const t = JSON.parse(await readFile(transcript, "utf8"));
      hash = promptHash(t.system, t.tools, t.messages[0].content);
    }
    if (hash === current[r.brief]) runs.push(r);
  }

  // Latest comparison per run under this scorer and calculated run; score any run that lacks one.
  const comparisons = new Map<string, { summary: any; details: any }>();
  for (const r of runs) {
    const { rows } = await db().query<{ summary: any; details: any }>(
      `select summary, details from analysis.comparisons where ai_run_id = $1 and calculated_run_id = $2 and scorer_version = $3
       order by created_at desc limit 1`, [r.run_id, calculatedRunId, SCORER_VERSION]);
    comparisons.set(r.run_id, rows[0] ?? (await scoreRun(r.run_id, calculatedRunId)));
  }

  const { rows: insightRows } = await db().query<{ insight_id: string; run_id: string; insight_type: string; taxon_concept_id: string | null; related_taxa: string[]; region: string | null; summary: string; figures: any; query_ids: string[] }>(
    "select insight_id::text, run_id::text, insight_type, taxon_concept_id, related_taxa, region, summary, figures, query_ids from analysis.insights where run_id = any($1::uuid[])",
    [runs.map((r) => r.run_id)],
  );
  const insightsOf = (runId: string) => insightRows.filter((i) => i.run_id === runId);

  const perBrief: Record<string, unknown> = {};
  const recalls: Partial<Record<Brief, number[]>> = {};
  const adjudicationRows: Record<string, unknown>[] = [];
  const ungroundedRows: Record<string, unknown>[] = [];

  for (const brief of BRIEFS) {
    const bruns = runs.filter((r) => r.brief === brief);
    if (!bruns.length) continue;
    const cs = bruns.map((r) => comparisons.get(r.run_id)!);
    recalls[brief] = cs.map((c) => c.summary.discovery_recall_overall ?? 0);

    // Discovery per priority set, pooled over runs.
    const sets: Record<string, { found: number; mentioned: number; of: number }> = {};
    for (const c of cs) for (const [k, v] of Object.entries(c.details.discovery as Record<string, { found: number; mentioned: number; of: number }>)) {
      sets[k] ??= { found: 0, mentioned: 0, of: 0 };
      sets[k].found += v.found; sets[k].mentioned += v.mentioned; sets[k].of += v.of;
    }

    // Grounding, pooled.
    let numbers = 0, grounded = 0, insights = 0, fullyGrounded = 0;
    for (const c of cs) {
      const g = c.summary.grounding;
      numbers += g.numbers; grounded += Math.round((g.numbers_grounded ?? 0) * g.numbers);
      insights += c.summary.ai_insights; fullyGrounded += Math.round((g.insights_fully_grounded ?? 0) * c.summary.ai_insights);
    }

    // Coverage, pooled.
    const coverage: Record<string, number> = {};
    for (const c of cs) for (const [k, v] of Object.entries(c.summary.coverage as Record<string, number>)) coverage[k] = (coverage[k] ?? 0) + v;
    const covTotal = Object.values(coverage).reduce((a, b) => a + b, 0);

    // Consistency: pairwise Jaccard of the taxa each run reports (individual insights only).
    const taxaSets = bruns.map((r) => new Set(insightsOf(r.run_id).flatMap((i) => [i.taxon_concept_id, ...(i.related_taxa ?? [])]).filter((x): x is string => Boolean(x))));
    const pairs: number[] = [];
    for (let i = 0; i < taxaSets.length; i++) for (let j = i + 1; j < taxaSets.length; j++) pairs.push(jaccard(taxaSets[i]!, taxaSets[j]!));
    const runsPerTaxon = new Map<string, number>();
    for (const s of taxaSets) for (const t of s) runsPerTaxon.set(t, (runsPerTaxon.get(t) ?? 0) + 1);

    perBrief[brief] = {
      runs: bruns.map((r) => ({ run_id: r.run_id, prompt_version: r.prompt_version, cost_usd: r.usage?.estimatedCostUsd !== undefined ? Number(r.usage.estimatedCostUsd.toFixed(2)) : null, turns: r.usage?.turns ?? null })),
      cost_usd: meanCi(bruns.map((r) => r.usage?.estimatedCostUsd ?? 0)),
      insights_per_run: meanCi(cs.map((c) => c.summary.ai_insights)),
      discovery_recall_by_key: meanCi(recalls[brief]!),
      discovery_recall_by_mention: meanCi(cs.map((c) => c.summary.discovery_recall_by_mention ?? 0)),
      discovery_by_set: Object.fromEntries(Object.entries(sets).map(([k, v]) => [k, { by_key: wilson(v.found, v.of), by_mention: wilson(v.mentioned, v.of) }])),
      reproduction: brief === "open" ? null : {
        figure_agreement: meanCi(cs.map((c) => c.summary.reproduction.figure_agreement ?? 0)),
        headline_counts_exact: wilson(
          cs.reduce((a, c) => a + c.summary.reproduction.headline_counts.filter((h: any) => h.agrees).length, 0),
          cs.reduce((a, c) => a + c.summary.reproduction.headline_counts.length, 0)),
        strictly_matched: wilson(
          cs.reduce((a, c) => a + c.summary.reproduction.matched, 0),
          cs.reduce((a, c) => a + c.summary.reproduction.matched + c.summary.reproduction.unmatched, 0)),
      },
      flag_agreement: brief === "open" ? null : {
        per_run: meanCi(cs.map((c) => c.summary.agreement.share ?? 0)),
        pooled: wilson(cs.reduce((a, c) => a + c.summary.agreement.flag_agrees, 0), cs.reduce((a, c) => a + c.summary.agreement.insights, 0)),
      },
      grounding: { numbers: wilson(grounded, numbers), insights_fully_grounded: wilson(fullyGrounded, insights) },
      coverage: Object.fromEntries(Object.entries(coverage).map(([k, v]) => [k, wilson(v, covTotal)])),
      consistency: {
        taxa_jaccard: pairs.length ? meanCi(pairs) : null,
        taxa_reported: runsPerTaxon.size,
        taxa_in_every_run: [...runsPerTaxon.values()].filter((v) => v === bruns.length).length,
        taxa_in_one_run: [...runsPerTaxon.values()].filter((v) => v === 1).length,
      },
    };

    // Adjudication sample: beyond and thematic insights, in a fixed order by hash of insight id.
    for (const r of bruns) {
      const cls = new Map((comparisons.get(r.run_id)!.details.coverage as { insight_id: string; class: string }[]).map((c) => [String(c.insight_id), c.class]));
      for (const i of insightsOf(r.run_id)) {
        const c = cls.get(i.insight_id);
        if (c !== "beyond" && c !== "thematic") continue;
        adjudicationRows.push({
          brief, run_id: r.run_id.slice(0, 8), insight_id: i.insight_id, class: c, insight_type: i.insight_type,
          category: i.figures?.category ?? "", region: i.region ?? "", summary: i.summary,
          order: createHash("md5").update(i.insight_id).digest("hex").slice(0, 8),
        });
      }
      for (const g of comparisons.get(r.run_id)!.details.grounding as { insight_id: string; summary: string; ungrounded: { path: string; value: number }[] }[]) {
        for (const u of g.ungrounded) ungroundedRows.push({ brief, run_id: r.run_id.slice(0, 8), insight_id: String(g.insight_id), path: u.path, value: u.value, summary: g.summary });
      }
    }
  }

  // Mark the sample: the first N per brief in hash order.
  adjudicationRows.sort((a, b) => String(a.brief).localeCompare(String(b.brief)) || String(a.order).localeCompare(String(b.order)));
  const seen: Record<string, number> = {};
  for (const r of adjudicationRows) {
    seen[String(r.brief)] = (seen[String(r.brief)] ?? 0) + 1;
    r.sampled = seen[String(r.brief)]! <= ADJUDICATION_SAMPLE_PER_BRIEF ? 1 : 0;
  }

  await mkdir(EVAL_DIR, { recursive: true });
  const adjFile = path.join(EVAL_DIR, "adjudication.csv");
  const ungFile = path.join(EVAL_DIR, "ungrounded.csv");
  await writeSheet(adjFile, ["brief", "run_id", "insight_id", "class", "insight_type", "category", "region", "order", "sampled", "summary", "verdict", "note", "adjudicator"],
    adjudicationRows, (r) => String(r.insight_id), ["verdict", "note", "adjudicator"]);
  await writeSheet(ungFile, ["brief", "run_id", "insight_id", "path", "value", "summary", "verdict", "note", "adjudicator"],
    ungroundedRows, (r) => `${r.insight_id}|${r.path}`, ["verdict", "note", "adjudicator"]);

  // Verdicts entered so far.
  const verdicts = (rows: Record<string, string>[], values: string[]) => Object.fromEntries(BRIEFS.map((b) => {
    const done = rows.filter((r) => r.brief === b && r.verdict);
    return [b, { adjudicated: done.length, ...Object.fromEntries(values.map((v) => [v, wilson(done.filter((r) => r.verdict === v).length, done.length)])) }];
  }));
  const adj = (await readSheet(adjFile)).filter((r) => r.sampled === "1");
  const ung = await readSheet(ungFile);

  const diffs: Record<string, unknown> = {};
  for (const [a, b] of [["guided", "named"], ["named", "open"], ["guided", "open"]] as const) {
    if (recalls[a] && recalls[b]) diffs[`${a}_minus_${b}`] = welch(recalls[a]!, recalls[b]!);
  }

  const result = {
    created_at: new Date().toISOString(),
    scorer_version: SCORER_VERSION,
    calculated_run_id: calculatedRunId,
    prompt_hashes: current,
    briefs: perBrief,
    discovery_recall_differences: diffs,
    adjudication: verdicts(adj, ["supported", "plausible", "wrong"]),
    ungrounded_numbers: verdicts(ung, ["derived", "uncited", "rounding", "unsupported"]),
  };
  await writeFile(path.join(EVAL_DIR, "summary.json"), JSON.stringify(result, null, 1) + "\n");
  return result;
}
