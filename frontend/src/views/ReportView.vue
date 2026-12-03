<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { insightsCsvUrl, portalApi, type Insight, type InsightQuery, type InsightType, type Summary } from '@/apis/portal'
import { MIN_TAXA_FOR_BALANCE, caveatOf, dayText as day, fmt, methodsHref, pct, pctChange, regionBalance, taxonName } from '@/lib/insights'
import { useAsync } from '@/lib/useAsync'
import AsyncState from '@/components/AsyncState.vue'
import SiteSearch from '@/components/SiteSearch.vue'
import FeedbackButton from '@/components/FeedbackButton.vue'
import LedgerRow from '@/components/LedgerRow.vue'
import RegionMap from '@/components/RegionMap.vue'

/**
 * The monthly report as a ledger: one row per signal with its count and the three findings to look
 * at first. A row opens in place to a short table of its top findings, with links to the full list,
 * the method and a CSV. Search leads the page, since most visitors arrive with a species in mind.
 */

type Id = 'silent' | 'range' | 'rate' | 'region' | 'notable'

/** What each ledger row lists: the same filters drive its top findings, its full list and its CSV. */
const QUERIES: Record<Id, InsightQuery & { type: Exclude<InsightType, 'other'> }> = {
  silent: { type: 'silent_species', label: 'silent', sort: 'baseline_annual_mean', limit: 5 },
  range: { type: 'range_change', label: 'contraction', region: 'national', sort: 'aoo_change_reliable', limit: 5 },
  rate: { type: 'reporting_rate', label: 'decline', region: 'national', sort: 'detection_ratio', limit: 5 },
  region: { type: 'co_movement', flagged: true, sort: 'p_decline', limit: 10 },
  notable: { type: 'notable_record', sort: 'distance', limit: 5 },
}
const IDS = Object.keys(QUERIES) as Id[]

const { data, loading, error } = useAsync(async () => {
  const [summary, ...lists] = await Promise.all([
    portalApi.summary(),
    ...IDS.map((id) => portalApi.insights(QUERIES[id]).then((r) => r.items)),
  ])
  return { summary: summary as Summary, lists: Object.fromEntries(IDS.map((id, k) => [id, lists[k] as Insight[]])) as Record<Id, Insight[]> }
})

// The map in the top section: its own request, so neither it nor the ledger waits on the other.
const regions = useAsync(() => portalApi.regions())
const balance = computed(() => regionBalance(regions.data.value?.regions ?? []))
const together = computed(() => (regions.data.value?.regions ?? []).filter((r) => r.co_movement?.flag).map((r) => r.region))
function regionTip(name: string) {
  const cm = regions.data.value?.regions.find((r) => r.region === name)?.co_movement
  if (!cm) return `${name}: no threatened taxa with enough records`
  const flag = cm.flag === 'co_decline' ? '. Moved together: down' : cm.flag === 'co_increase' ? '. Moved together: up' : ''
  return `${name}: ${cm.declines} recorded less often, ${cm.increases} more often, of ${cm.taxa_assessed}${flag}`
}

const count = (s: Summary, type: string, labels?: string[], national?: boolean) =>
  s.counts
    .filter((c) => c.insight_type === type && (!labels || labels.includes(c.label)) && (national === undefined || c.national === national))
    .reduce((a, c) => a + c.n, 0)

const yrs = (w?: { start: string; end: string }) => (w ? `${w.start.slice(0, 4)}–${w.end.slice(0, 4)}` : '')

type Tone = 'alert' | 'good' | 'ink'
interface Item {
  key: number
  name: string
  /** The name shown is the scientific one (no common name): set it in italics. */
  sciOnly: boolean
  sci: string | null
  to: string
  status: string
  caveat: string | null
  evidence: string
  value: string
  bar: number
  tone: Tone
  feedback: { insight_id: number; taxon_concept_id?: string; region?: string; subject: string }
}
interface Row {
  id: Id
  title: string
  count: number
  tone: Tone
  how: string
  cols: [string, string]
  top: { name: string; sciOnly: boolean; value: string }[]
  items: Item[]
  all: string
  methods: string
  csv: string
}

const rows = computed<Row[]>(() => {
  const d = data.value
  if (!d) return []
  const s = d.summary
  const windows = `${yrs(s.run.window_baseline)} against ${yrs(s.run.window_recent)}`
  const lookback = s.run.params?.silentSpecies?.lookbackMonths ?? 36

  const base = (i: Insight, title: string): Omit<Item, 'evidence' | 'value' | 'bar' | 'tone'> => {
    const isRegion = i.insight_type === 'co_movement'
    const name = isRegion ? (i.region ?? '') : taxonName(i)
    return {
      key: i.insight_id,
      name,
      sciOnly: !isRegion && !i.vernacular_name && !!i.scientific_name,
      sci: !isRegion && i.vernacular_name ? i.scientific_name : null,
      to: isRegion ? `/regions/${encodeURIComponent(i.region ?? '')}` : `/taxa/${encodeURIComponent(i.taxon_concept_id ?? '')}`,
      status: isRegion ? (i.figures.flag === 'co_increase' ? 'Co-increase' : 'Co-decline') : (i.national_status ?? '—'),
      caveat: caveatOf(i),
      feedback: {
        insight_id: i.insight_id,
        taxon_concept_id: i.taxon_concept_id ?? undefined,
        region: i.region ?? undefined,
        subject: `${title}: ${name}`,
      },
    }
  }
  const top = (items: Item[]) => items.slice(0, 3).map((i) => ({ name: i.name, sciOnly: i.sciOnly, value: i.value }))
  const links = (id: Id) => ({
    all: `/insights/${QUERIES[id].type}`,
    methods: methodsHref(QUERIES[id].type),
    csv: insightsCsvUrl({ ...QUERIES[id], limit: undefined }),
  })

  // 1 · Silent
  const silentMax = Math.max(1, ...d.lists.silent.map((i) => i.figures.months_since_last_record ?? 0))
  const silent = d.lists.silent.map((i) => ({
    ...base(i, 'Gone silent'),
    evidence: day(i.figures.last_record_date),
    value: `${fmt(i.figures.months_since_last_record)} mo`,
    bar: (i.figures.months_since_last_record ?? 0) / silentMax,
    tone: 'alert' as Tone,
  }))

  // 2 · Range
  const range = d.lists.range.map((i) => {
    const a = i.figures.aoo_10km_km2 ?? {}
    return {
      ...base(i, 'Range contracting'),
      evidence: `${fmt(a.baseline)} → ${fmt(a.recent)}`,
      value: pct(a.change),
      bar: Math.min(1, Math.abs(a.change ?? 0)),
      tone: 'alert' as Tone,
    }
  })

  // 3 · Reporting rate
  const rate = d.lists.rate.map((i) => ({
    ...base(i, 'Recorded less often'),
    evidence: `${fmt(i.figures.detections?.baseline)} → ${fmt(i.figures.detections?.recent)}`,
    value: pctChange(i.figures.detection_ratio),
    bar: Math.min(1, Math.max(0, 1 - (i.figures.detection_ratio ?? 1))),
    tone: 'alert' as Tone,
  }))

  // 4 · Co-movement
  const region = d.lists.region.map((i) => {
    const f = i.figures
    const up = f.flag === 'co_increase'
    const moved = up ? f.increases : f.declines
    const q = up ? f.q_increase : f.q_decline
    return {
      ...base(i, 'Bioregions moving together'),
      evidence: `${moved} of ${f.taxa_assessed} ${up ? 'up' : 'down'}`,
      value: `q ${typeof q === 'number' ? q.toFixed(2) : '—'}`,
      bar: f.taxa_assessed ? moved / f.taxa_assessed : 0,
      tone: (up ? 'good' : 'alert') as Tone,
    }
  })

  // 5 · Notable records
  const notableMax = Math.max(1, ...d.lists.notable.map((i) => i.figures.max_distance_to_prior_km ?? 0))
  const notable = d.lists.notable.map((i) => {
    const km = i.figures.max_distance_to_prior_km
    return {
      ...base(i, 'Records out of place'),
      evidence: i.region ?? '—',
      value: km === null || km === undefined ? 'no earlier record' : `${fmt(km)} km`,
      bar: km === null || km === undefined ? 1 : km / notableMax,
      tone: 'ink' as Tone,
    }
  })

  return [
    {
      id: 'silent', title: 'Gone silent', tone: 'alert',
      count: count(s, 'silent_species', ['silent']),
      how: `No record anywhere in the last ${lookback} months. Listed by how often they were recorded before.`,
      cols: ['Last record', 'Months since'],
      items: silent, top: top(silent), ...links('silent'),
    },
    {
      id: 'range', title: 'Range contracting', tone: 'alert',
      count: count(s, 'range_change', ['contraction'], true),
      how: `Area of occupancy on the 10 km grid, wild records only, ${windows}.`,
      cols: ['Area km²', 'Change'],
      items: range, top: top(range), ...links('range'),
    },
    {
      id: 'rate', title: 'Recorded less often', tone: 'alert',
      count: count(s, 'reporting_rate', ['decline'], true),
      how: `How often it turns up where its group is being recorded, ${windows}. Flagged when the 95% interval excludes no change.`,
      cols: ['Detections', 'Change'],
      items: rate, top: top(rate), ...links('rate'),
    },
    {
      id: 'region', title: 'Bioregions moving together', tone: 'ink',
      count: count(s, 'co_movement', ['co_decline', 'co_increase']),
      how: 'More threatened taxa moved the same way than the national rate predicts. A screening test: q allows for testing every bioregion, and below 0.05 is the stronger signal.',
      cols: ['Taxa that moved', 'Share, and q'],
      items: region, top: top(region).map((t, k) => ({ ...t, value: region[k]!.evidence })), ...links('region'),
    },
    {
      id: 'notable', title: 'Records out of place', tone: 'ink',
      count: count(s, 'notable_record'),
      how: 'Records far from anywhere the taxon was recorded before. As often an error as a discovery: check before citing.',
      cols: ['Bioregion', 'Distance from earlier records'],
      items: notable, top: top(notable), ...links('notable'),
    },
  ]
})

const open = ref<Id | null>(null)
const toggle = (id: Id) => (open.value = open.value === id ? null : id)

const monthName = computed(() => {
  const m = data.value?.summary.run.report_month
  return m ? new Date(`${m}-01T00:00:00`).toLocaleDateString('en-AU', { month: 'long', year: 'numeric' }) : 'This month'
})
const records = computed(() => {
  const n = data.value?.summary.corpus.analysable_records
  return n ? `${(n / 1e6).toFixed(2)}M records` : ''
})
const toneBar: Record<Tone, string> = { alert: 'bg-alert', good: 'bg-good', ink: 'bg-foreground' }
</script>

<template>
  <section class="grid items-center gap-x-14 gap-y-8 pt-6 pb-12 sm:pt-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
    <div>
      <h1 class="text-3xl leading-tight font-semibold tracking-tight sm:text-[44px]">Find a threatened species or bioregion</h1>
      <p class="mt-4 mb-7 font-mono text-[15px] text-muted-foreground">
        <template v-if="data">{{ fmt(data.summary.corpus.taxa) }} taxa · {{ records }} · {{ monthName }}</template>&#8203;
      </p>
      <SiteSearch size="large" placeholder="Regent Honeyeater, Brigalow Belt South…" />
    </div>

    <figure class="m-0">
      <RegionMap
        :values="balance"
        mode="diverging"
        :outlined="together"
        :tooltip="regionTip"
        :height="470"
        blank-fill="#e8dfcb"
        stroke="var(--background)"
      />
      <figcaption class="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-muted-foreground">
        <span class="flex items-center gap-1.5"><span class="size-3 bg-alert/70" aria-hidden="true" />More species recorded less often</span>
        <span class="flex items-center gap-1.5"><span class="size-3 bg-good/70" aria-hidden="true" />More recorded more often</span>
        <span class="flex items-center gap-1.5"><span class="size-3 border-[1.5px] border-foreground" aria-hidden="true" />Moved together</span>
        <span class="flex items-center gap-1.5"><span class="size-3 bg-[#e8dfcb]" aria-hidden="true" />Too few to assess</span>
        <RouterLink to="/regions" class="link sm:ml-auto">Explore bioregions</RouterLink>
      </figcaption>
      <p class="sr-only">
        Bioregions shaded by threatened taxa recorded more often minus those recorded less often, 2017–19 against 2022–24,
        as a share of those assessed; blank under {{ MIN_TAXA_FOR_BALANCE }} taxa. Select a bioregion to open it.
      </p>
    </figure>
  </section>

  <section aria-labelledby="ledger-heading" class="pb-16">
    <div class="flex flex-wrap items-baseline gap-x-6 gap-y-1 border-b border-rule pb-3.5">
      <h2 id="ledger-heading" class="text-[22px] font-semibold">{{ monthName }}</h2>
      <p class="text-[15px] text-foreground/80">
        Signals to check, not listing assessments.
        <RouterLink to="/methods#caveats" class="text-brand underline-offset-2 hover:underline">Caveats</RouterLink>
      </p>
    </div>

    <AsyncState :loading="loading" :error="error">
      <LedgerRow
        v-for="row in rows"
        :key="row.id"
        :title="row.title"
        :count="fmt(row.count)"
        :tone="row.tone"
        :top="row.top"
        :open="open === row.id"
        @toggle="toggle(row.id)"
      >
          <p class="mb-4 max-w-3xl text-[15px] text-muted-foreground">{{ row.how }}</p>
          <div class="overflow-x-auto">
            <table class="w-full min-w-[46rem] border-collapse bg-card text-[15px]">
              <thead>
                <tr class="border-b border-rule text-left text-[13px] text-muted-foreground">
                  <th scope="col" class="px-4 py-2.5 font-normal">{{ row.id === 'region' ? 'Bioregion' : 'Species' }}</th>
                  <th scope="col" class="py-2.5 pr-4 font-normal">{{ row.id === 'region' ? 'Direction' : 'Status' }}</th>
                  <th scope="col" class="py-2.5 pr-4 font-normal">{{ row.cols[0] }}</th>
                  <th scope="col" class="w-72 py-2.5 pr-4 pl-6 font-normal">{{ row.cols[1] }}</th>
                  <th scope="col" class="py-2.5 pr-4 font-normal"><span class="sr-only">Comment</span></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="i in row.items" :key="i.key" class="border-b last:border-b-0">
                  <td class="px-4 py-3.5">
                    <RouterLink :to="i.to" class="font-medium hover:underline" :class="{ italic: i.sciOnly }">{{ i.name }}</RouterLink>
                    <i v-if="i.sci" class="ml-1.5 text-sm text-muted-foreground">{{ i.sci }}</i>
                    <span v-if="i.caveat" class="block text-sm text-alert">{{ i.caveat }}</span>
                  </td>
                  <td class="py-3.5 pr-4">{{ i.status }}</td>
                  <td class="py-3.5 pr-4 font-mono whitespace-nowrap">{{ i.evidence }}</td>
                  <td class="py-3.5 pr-4 pl-6">
                    <div class="flex items-center gap-3">
                      <div class="h-2 flex-1 bg-muted" aria-hidden="true">
                        <div class="h-2" :class="toneBar[i.tone]" :style="{ width: `${Math.round(i.bar * 100)}%` }" />
                      </div>
                      <span class="min-w-[4.5rem] text-right font-mono">{{ i.value }}</span>
                    </div>
                  </td>
                  <td class="py-3.5 pr-4 text-right"><FeedbackButton :context="i.feedback" /></td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="mt-4 flex flex-wrap gap-x-7 gap-y-1 text-[15px]">
            <RouterLink :to="row.all" class="text-brand underline underline-offset-2">All {{ fmt(row.count) }}</RouterLink>
            <RouterLink :to="row.methods" class="text-brand underline underline-offset-2">How this is calculated</RouterLink>
            <a :href="row.csv" download class="text-brand underline underline-offset-2">CSV</a>
          </p>
      </LedgerRow>
    </AsyncState>
  </section>
</template>
