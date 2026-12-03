import apiClient, { API_BASE_URL } from './apiClient'

/** Shapes returned by the backend's portal routes (backend/src/api/portal.ts). */

export type InsightType = 'silent_species' | 'range_change' | 'reporting_rate' | 'co_movement' | 'notable_record' | 'other'

export interface Insight {
  insight_id: number
  insight_type: InsightType
  taxon_concept_id: string | null
  scientific_name: string | null
  vernacular_name: string | null
  national_status: string | null
  kingdom: string | null
  taxon_class: string | null
  region: string | null
  period_start: string
  period_end: string
  figures: Record<string, any>
  confidence: Record<string, any>
  summary: string
  query_ids: number[]
  related_taxa: string[]
}

export interface Summary {
  run: {
    run_id: string
    params_version: string
    report_month: string
    baseline: { start: string; end: string }
    window_baseline: { start: string; end: string }
    window_recent: { start: string; end: string }
    finished_at: string
    /** The full calculated-run parameters (backend/src/analysis/params.ts), as written into the run. */
    params?: CalculatedParams
  }
  counts: { insight_type: InsightType; national: boolean; label: string; n: number }[]
  corpus: {
    analysable_records: number
    taxa: number
    statistical_tier: number
    datasets: number
    latest_record: string
    doi: string
  }
}

type Window = { start: string; end: string }

/** Mirrors CALCULATED_PARAMS in backend/src/analysis/params.ts. */
export interface CalculatedParams {
  version: string
  reportMonth: string
  statisticalTierMinRecords: number
  baseline: Window
  insights?: string[]
  silentSpecies: { lookbackMonths: number; evidenceGapMaxRecords: number; regionalMinBaselineRecords: number }
  rangeChange: {
    baselineWindow: Window
    recentWindow: Window
    aooFineCellM: number
    wildOnly: boolean
    aooCoarseCellM: number
    flagChange: number
    minRecordsPerWindow: number
    minPreciseShareForFineAoo: number
  }
  reportingRate: {
    wildOnly: boolean
    declineRatio: number
    increaseRatio: number
    z: number
    minDetectionsPerWindow: number
    minRecordsPerWindow: number
  }
  coMovement: { minTaxa: number; alpha: number }
  notableRecords: { outsideRangeKm: number; outOfSeasonMaxShare: number; seasonMinBaselineRecords: number }
}

export interface Region {
  region: string
  co_movement: Record<string, any> | null
  insights: number
  silences: number
  notable: number
  rate_flags: number
}

export interface Run {
  run_id: string
  arm: 'calculated' | 'ai'
  brief: 'guided' | 'named' | 'open' | null
  model: string | null
  prompt_version: string | null
  params_version: string | null
  status: string
  started_at: string
  finished_at: string | null
  usage: Record<string, any> | null
  error: string | null
  insights: number
  score: Record<string, any> | null
  calculated_run_id: string | null
  scorer_version: string | null
}

export interface LoggedQuery {
  query_id: number
  sql: string
  row_count: number
  truncated: boolean
  error: string | null
  duration_ms: number
}

export interface ManualBaseline {
  model_version: string
  calculated_run_id: string
  steps: { insight: string; step: string; unit: string; units: number; perUnit: Record<string, number> }[]
  totals: { queries: number; downloads: number; joins: number; computations: number; ala_request_floor_hours: number }
  platform: {
    manual_steps: number
    calculated_arm_seconds: number
    ai_arm: { brief: string; runs: number; mean_cost: number; mean_minutes: number; mean_turns: number; mean_queries: number }[]
  }
}

export interface InsightQuery {
  run?: string
  type?: InsightType
  label?: string
  region?: string
  taxon?: string
  group?: string
  q?: string
  sort?: string
  flagged?: boolean
  limit?: number
  offset?: number
}

/** A threatened taxon as search and the species list return it. */
/** GET /taxa/:id — a taxon, its findings, and whether to believe them (provenance, protection). */
export interface TaxonDetail {
  run: string
  taxon: Record<string, any>
  insights: Insight[]
  ai_insights: Record<string, any>[]
  provenance: {
    baseline_wild_records: number
    recent_wild_records: number
    /** Share of baseline-window wild records from datasets with none in the recent window. */
    baseline_share_from_sources_no_longer_recording: number | null
    datasets_since_2015: number | null
    top_dataset_share: number | null
  } | null
  dataset_years: { year: number; data_resource_uid: string; name: string | null; kind: string | null; records: number; wild: number }[]
  /** States whose sensitive-species list ALA applies to this taxon. */
  sensitivity: { states: string[]; flagged_records: number } | null
  /** Notable records of this taxon computed in the run but not published, because it is protected. */
  withheld_notable_records: { findings: number; records: number } | null
  /** Records filed under another name that this listing takes in. */
  concept_members: { member_scientific_name: string; state_province: string; note: string; records: number }[]
}

export interface TaxonSummary {
  taxon_concept_id: string
  scientific_name: string | null
  vernacular_name: string | null
  national_status: string | null
  kingdom: string | null
  taxon_class: string | null
  records_since_2015: number
  /** Insights for this taxon in the current run. */
  insights: number
}

export interface SpeciesItem extends TaxonSummary {
  /** Insights with a kind or flag label (silent, contraction, decline, …). */
  flags: number
}

export type SpeciesGroup = 'birds' | 'mammals' | 'reptiles' | 'amphibians' | 'plants' | 'other'

export interface SpeciesQuery {
  q?: string
  group?: SpeciesGroup
  status?: string
  flagged?: boolean
  sort?: 'name' | 'records' | 'insights'
  limit?: number
  offset?: number
}

export interface SearchResult {
  taxa: TaxonSummary[]
  regions: { region: string; insights: number }[]
}

export interface Dataset {
  data_resource_uid: string
  name: string
  kind: string
  records: number
}

export type FeedbackKind = 'wrong' | 'missing' | 'useful' | 'other'

export interface FeedbackInput {
  kind: FeedbackKind
  comment: string
  page: string
  insight_id?: number
  taxon_concept_id?: string
  region?: string
  name?: string
  email?: string
  affiliation?: string
}

/** Query string from the defined, non-empty values only. */
function queryString(params: Record<string, string | number | boolean | undefined | null>): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') q.set(k, String(v))
  return q.toString()
}

/**
 * A CSV download of the insights matching a filter (up to 5000 rows, citation in the header).
 * Paging is dropped: the export is the whole filtered list.
 */
export function insightsCsvUrl(query: InsightQuery): string {
  const { limit: _limit, offset: _offset, ...rest } = query
  return `${API_BASE_URL}/insights?${queryString({ ...rest, format: 'csv' })}`
}

const get = async <T>(url: string, params?: object): Promise<T> => (await apiClient.get<T>(url, { params })).data

export const portalApi = {
  summary: (run?: string) => get<Summary>('/summary', { run }),
  insights: (query: InsightQuery) => get<{ run: string; total: number; items: Insight[] }>('/insights', query),
  regions: (run?: string) => get<{ run: string; regions: Region[] }>('/regions', { run }),
  taxon: (id: string, run?: string) => get<TaxonDetail>(`/taxa/${encodeURIComponent(id)}`, { run }),
  runs: () => get<{ runs: Run[] }>('/runs'),
  run: (id: string) => get<{ run: Run & { params: any; corpus: any }; comparison: Record<string, any> | null }>(`/runs/${id}`),
  baseline: (run?: string) => get<{ run: string; baseline: ManualBaseline | null }>('/baseline', { run }),
  currency: () => get<{ months: { month: string; records: number; wild: number; datasets: number }[] }>('/currency'),
  taxonSeries: (id: string, run?: string) =>
    get<{
      windows: { baseline: { start: string; end: string }; recent: { start: string; end: string } }
      years: { year: number; records: number; wild: number; datasets: number }[]
      regions: { region: string; baseline: number; recent: number; since_2015: number }[]
    }>(`/taxon-series/${encodeURIComponent(id)}`, { run }),
  queries: (ids: number[]) => get<{ queries: LoggedQuery[] }>('/queries', { ids: ids.join(',') }),
  search: (q: string, signal?: AbortSignal) =>
    apiClient.get<SearchResult>('/search', { params: { q }, signal }).then((r) => r.data),
  species: (query: SpeciesQuery) =>
    get<{ total: number; items: SpeciesItem[]; statuses?: { status: string; taxa: number }[] }>('/species', {
      ...query,
      flagged: query.flagged ? 'true' : undefined,
    }),
  datasets: (limit?: number) => get<{ total: number; items: Dataset[] }>('/datasets', { limit }),
  feedback: (body: FeedbackInput) => apiClient.post<{ ok: true; id: number }>('/feedback', body).then((r) => r.data),
}
