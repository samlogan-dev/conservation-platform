import raw from './evaluationSummary.json'

/**
 * The honours evaluation (AI arm against the calculated arm), frozen from
 * backend/data/evaluation/summary.json. The AI runs are not in the preview database, so the
 * evaluation renders from this file rather than from /runs.
 */
export interface Mean { mean: number; ci95: [number, number]; min: number; max: number; n: number }
export interface Share { k: number; n: number; p: number; ci95: [number, number] }

export type Brief = 'guided' | 'named' | 'open'
export const BRIEFS: Brief[] = ['guided', 'named', 'open']
export const BRIEF_TEXT: Record<Brief, string> = {
  guided: 'asked for the five insights by their full definitions',
  named: 'asked for the same five by name and purpose only, choosing its own method',
  open: 'asked only what a threatened-species practitioner should know this month',
}

export const FINDING_SETS: Record<string, string> = {
  silent: 'Silent taxa',
  regional_silence: 'Regional silences',
  contraction: 'Range contractions',
  rate_decline: 'Reporting-rate declines',
  co_decline: 'Regional co-declines',
  notable: 'Notable records',
}

export interface BriefSummary {
  runs: { run_id: string; prompt_version: string; cost_usd: number; turns: number }[]
  cost_usd: Mean
  insights_per_run: Mean
  discovery_recall_by_key: Mean
  discovery_recall_by_mention: Mean
  discovery_by_set: Record<string, { by_key: Share; by_mention: Share }>
  reproduction: { figure_agreement: Mean; headline_counts_exact: Share; strictly_matched: Share } | null
  flag_agreement: { per_run: Mean; pooled: Share } | null
  grounding: { numbers: Share; insights_fully_grounded: Share }
  coverage: { beyond: Share; headline: Share; thematic: Share; corroborated: Share }
  consistency: { taxa_jaccard: Mean; taxa_reported: number; taxa_in_every_run: number; taxa_in_one_run: number }
}

export interface EvaluationSummary {
  created_at: string
  scorer_version: string
  calculated_run_id: string
  briefs: Record<Brief, BriefSummary>
  discovery_recall_differences: Record<string, { diff: number; ci95: [number, number] }>
  adjudication: Record<Brief, { adjudicated: number; supported: Share; plausible: Share; wrong: Share }>
  ungrounded_numbers: Record<Brief, { adjudicated: number; derived: Share; uncited: Share; rounding: Share; unsupported: Share }>
}

export const evaluation = raw as unknown as EvaluationSummary

/** 0.835 → "84%"; with digits, 0.9975 → "99.8%". */
export const pct = (x: number | null | undefined, digits = 0) =>
  x === null || x === undefined ? '—' : `${(x * 100).toFixed(digits)}%`
export const ci = (c: [number, number] | undefined, digits = 0) => (c ? `${pct(c[0], digits)}–${pct(c[1], digits)}` : '')

export const totalRuns = BRIEFS.reduce((a, b) => a + evaluation.briefs[b].runs.length, 0)
