<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import { Check, Copy, ExternalLink } from 'lucide-vue-next'
import { insightsCsvUrl, portalApi } from '@/apis/portal'
import { CORPUS_DOI, PLATFORM_NAME, GROUP_LABELS, dayText, fmt, groupOf, labelOf } from '@/lib/insights'
import { useAsync } from '@/lib/useAsync'
import AsyncState from '@/components/AsyncState.vue'
import InsightRow from '@/components/InsightRow.vue'
import RegionMap from '@/components/RegionMap.vue'
import TimeBars from '@/components/TimeBars.vue'
import CsvLink from '@/components/CsvLink.vue'
import FeedbackButton from '@/components/FeedbackButton.vue'
import NotFound from '@/components/NotFound.vue'
import PageHeader from '@/components/PageHeader.vue'

/**
 * A species: what this month's report flags about it first, then the records behind those flags
 * (by year and by bioregion), then how far to trust them and how to cite them. Unflagged results,
 * the map and the AI arm's notes sit behind disclosures.
 */
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, loading, error, status } = useAsync(async () => {
  const [taxon, series, summary] = await Promise.all([
    portalApi.taxon(id.value),
    portalApi.taxonSeries(id.value),
    portalApi.summary().catch(() => null),
  ])
  return { ...taxon, series, summary }
}, [id])

const name = computed(() => String(data.value?.taxon.vernacular_name ?? data.value?.taxon.scientific_name ?? ''))
const sci = computed(() => (data.value?.taxon.vernacular_name ? data.value.taxon.scientific_name : undefined))
const meta = computed(() => {
  const t = data.value?.taxon
  if (!t) return undefined
  return [
    t.national_status ?? 'status unknown',
    `${fmt(t.records_since_2015)} records since 2015`,
    t.last_record_day ? `last record ${dayText(t.last_record_day)}` : null,
  ]
    .filter(Boolean)
    .join('  /  ')
})
const group = computed(() => {
  const t = data.value?.taxon
  const g = t ? (groupOf(t as any) as keyof typeof GROUP_LABELS) : null
  return g ? GROUP_LABELS[g] : null
})

const flagged = computed(() => (data.value?.insights ?? []).filter((i) => labelOf(i)))
const unflagged = computed(() => (data.value?.insights ?? []).filter((i) => !labelOf(i)))
const monthName = computed(() => {
  const m = data.value?.summary?.run.report_month
  return m ? new Date(`${m}-01T00:00:00`).toLocaleDateString('en-AU', { month: 'long', year: 'numeric' }) : 'this month'
})

/** Same cut as the range-change "reliable first" sort (api/portal.ts SORTS.aoo_change_reliable). */
const DROPOUT_WARN = 0.5
/** Below range change's minimum per window (params rangeChange.minRecordsPerWindow), a share is noise. */
const DROPOUT_MIN_BASELINE = 20
const dropout = computed(() => {
  const p = data.value?.provenance
  return p && p.baseline_wild_records >= DROPOUT_MIN_BASELINE ? p.baseline_share_from_sources_no_longer_recording : null
})
const pct = (x: number) => `${Math.round(x * 100)}%`
/** The dataset supplying most of the taxon's records since 2015. */
const topDataset = computed(() => {
  const totals = new Map<string, number>()
  for (const d of data.value?.dataset_years ?? []) totals.set(d.name ?? d.data_resource_uid, (totals.get(d.name ?? d.data_resource_uid) ?? 0) + d.records)
  return [...totals.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
})
/** One source carrying most of the record is worth a warning colour: a change in that one programme moves everything. */
const TOP_SHARE_WARN = 0.8

const csvUrl = computed(() => insightsCsvUrl({ taxon: id.value }))
const feedbackContext = computed(() => ({ taxon_concept_id: id.value, subject: name.value || id.value }))

// ── Records per year ─────────────────────────────────────────────────────────
const yearPoints = computed(() => (data.value?.series.years ?? []).map((y) => ({ x: String(y.year), y: y.records, part: y.wild })))
const anyManaged = computed(() => yearPoints.value.some((p) => p.part < p.y))
const windows = computed(() => {
  const w = data.value?.series.windows
  return w
    ? [
        { from: w.baseline.start.slice(0, 4), to: w.baseline.end.slice(0, 4), label: 'before' },
        { from: w.recent.start.slice(0, 4), to: w.recent.end.slice(0, 4), label: 'after' },
      ]
    : []
})
const yrs = (w?: { start: string; end: string }) => (w ? `${w.start.slice(0, 4)}–${w.end.slice(2, 4)}` : '')

// ── By bioregion ─────────────────────────────────────────────────────────────
const silentHere = computed(() =>
  (data.value?.insights ?? []).filter((i) => i.figures.kind === 'regional_silence' && i.region).map((i) => i.region!),
)
const regionRows = computed(() => {
  const rows = [...(data.value?.series.regions ?? [])].sort((a, b) => b.baseline + b.recent - (a.baseline + a.recent))
  const max = Math.max(1, ...rows.map((r) => Math.max(r.baseline, r.recent)))
  return rows.map((r) => ({ ...r, b: r.baseline / max, r: r.recent / max, silent: silentHere.value.includes(r.region) }))
})
const REGIONS_SHOWN = 8
const allRegions = ref(false)
/** Regions with too few records in the two windows for a shift to mean anything stay blank on the map. */
const MIN_REGION_RECORDS = 5
const regionShift = computed(() =>
  Object.fromEntries(
    (data.value?.series.regions ?? [])
      .filter((r) => r.baseline + r.recent >= MIN_REGION_RECORDS)
      .map((r) => [r.region, (r.recent - r.baseline) / (r.recent + r.baseline)]),
  ),
)
function regionTip(n: string) {
  const r = data.value?.series.regions.find((x) => x.region === n)
  if (!r) return `${n}: no wild records since 2015`
  return `${n}: ${r.baseline} → ${r.recent} wild records${silentHere.value.includes(n) ? ' (gone quiet here)' : ''}`
}

// ── Citation ─────────────────────────────────────────────────────────────────
const citation = computed(() => {
  const d = data.value
  if (!d) return ''
  const t = d.taxon
  const run = d.summary?.run
  const what = t.vernacular_name ? `${t.vernacular_name} (${t.scientific_name})` : t.scientific_name
  const runText = run ? ` Report month ${run.report_month}, parameters ${run.params_version}.` : ''
  return `${PLATFORM_NAME} (December 2026). ${what}.${runText} ${location.origin}/taxa/${encodeURIComponent(id.value)}. Data: Atlas of Living Australia occurrence download, doi:${CORPUS_DOI}.`
})
const copied = ref(false)
async function copyCitation() {
  try {
    await navigator.clipboard.writeText(citation.value)
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch {
    /* clipboard blocked: the text is selectable */
  }
}
</script>

<template>
  <NotFound v-if="status === 404" what="taxon">
    We have no nationally threatened taxon with that identifier. Try the search above, or
    <RouterLink to="/species" class="link">browse all threatened species</RouterLink>.
  </NotFound>
  <AsyncState v-else :loading="loading" :error="error">
    <div v-if="data" class="pb-16">
      <PageHeader
        :title="name"
        :sub="sci"
        :meta="meta"
        :crumbs="[{ to: '/species', label: 'Species' }, ...(group ? [{ to: `/species?group=${groupOf(data.taxon as any)}`, label: group }] : [])]"
      >
        <template #actions>
          <FeedbackButton :context="feedbackContext" label="Something wrong?" variant="outline" />
          <a :href="csvUrl" download class="btn-outline">CSV</a>
          <a :href="`https://bie.ala.org.au/species/${id}`" target="_blank" rel="noopener" class="btn-outline">
            Atlas <ExternalLink class="size-4" aria-hidden="true" />
          </a>
        </template>
      </PageHeader>

      <p v-if="dropout !== null && dropout >= DROPOUT_WARN" class="mt-6 border-b border-alert/40 pb-4 text-[15px] text-alert">
        <strong>Check the sources before reading a trend:</strong> {{ pct(dropout) }} of its baseline wild records came from
        datasets with no record of it since. A source that stopped looks exactly like a decline.
      </p>

      <!-- What the report flags: the reason most people open this page. -->
      <section aria-labelledby="flags" class="pt-10">
        <h2 id="flags" class="mb-1 text-[22px] font-semibold">Flagged in {{ monthName }}</h2>
        <ul v-if="flagged.length" class="border-t border-rule">
          <InsightRow v-for="i in flagged" :key="i.insight_id" :insight="i" lead="signal" />
        </ul>
        <p v-else class="border-t border-rule py-5 text-[15px] text-muted-foreground">
          Nothing flagged for this taxon this month.
        </p>
        <details v-if="unflagged.length" class="disclosure mt-2">
          <summary>{{ unflagged.length }} other result{{ unflagged.length === 1 ? '' : 's' }}, not flagged</summary>
          <ul class="border-t">
            <InsightRow v-for="i in unflagged" :key="i.insight_id" :insight="i" lead="signal" />
          </ul>
        </details>
      </section>

      <!-- The records behind the flags. -->
      <section v-if="yearPoints.length || regionRows.length" class="grid gap-12 pt-12 lg:grid-cols-2">
        <figure v-if="yearPoints.length" class="m-0">
          <h2 class="text-lg font-semibold">Records per year</h2>
          <p class="mt-1 mb-3 text-sm text-muted-foreground">
            Shaded: the windows compared<template v-if="windows.length">, {{ yrs(data.series.windows.baseline) }} and {{ yrs(data.series.windows.recent) }}</template>.
            Recent years are still filling in.
          </p>
          <TimeBars
            :points="anyManaged ? yearPoints : yearPoints.map(({ x, y }) => ({ x, y }))"
            :bands="windows"
            y-label="records"
            :part-label="anyManaged ? 'wild' : undefined"
            rest-label="managed (havens, reintroductions)"
          />
        </figure>

        <div v-if="regionRows.length">
          <h2 class="text-lg font-semibold">Wild records by bioregion</h2>
          <p class="mt-1 mb-3 text-sm text-muted-foreground">
            Grey {{ yrs(data.series.windows.baseline) }}, green {{ yrs(data.series.windows.recent) }}. Raw counts, not adjusted
            for survey effort.
          </p>
          <table class="w-full border-collapse text-[15px]">
            <thead>
              <tr class="border-b border-rule text-left text-[13px] text-muted-foreground">
                <th scope="col" class="py-2 font-normal">Bioregion</th>
                <th scope="col" class="py-2 text-right font-normal">Before</th>
                <th scope="col" class="py-2 text-right font-normal">After</th>
                <th scope="col" class="w-36 py-2 pl-5 font-normal"><span class="sr-only">Comparison</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in allRegions ? regionRows : regionRows.slice(0, REGIONS_SHOWN)" :key="r.region" class="border-b">
                <td class="py-2.5">
                  <RouterLink :to="`/regions/${encodeURIComponent(r.region)}`" class="hover:underline">{{ r.region }}</RouterLink>
                  <span v-if="r.silent" class="ml-2 text-sm text-alert">gone quiet</span>
                </td>
                <td class="py-2.5 text-right font-mono">{{ fmt(r.baseline) }}</td>
                <td class="py-2.5 text-right font-mono" :class="r.silent ? 'text-alert' : ''">{{ fmt(r.recent) }}</td>
                <td class="py-2.5 pl-5" aria-hidden="true">
                  <div class="flex flex-col gap-1">
                    <div class="h-1.5 bg-foreground/25" :style="{ width: `${Math.max(1, r.b * 100)}%` }" />
                    <div class="h-1.5 bg-brand" :style="{ width: `${Math.max(r.recent ? 1 : 0, r.r * 100)}%` }" />
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
          <button v-if="regionRows.length > REGIONS_SHOWN" type="button" class="link mt-3 text-[15px]" @click="allRegions = !allRegions">
            {{ allRegions ? 'Fewer bioregions' : `All ${regionRows.length} bioregions` }}
          </button>
          <details class="disclosure mt-2">
            <summary>Show on a map</summary>
            <RegionMap
              :values="regionShift"
              mode="diverging"
              :outlined="silentHere"
              :tooltip="regionTip"
              :legend="['fewer', 'more']"
              blank-label="too few records"
              :height="340"
            />
            <p class="text-sm text-muted-foreground">
              Shade: (after − before) ÷ (after + before) wild records. Blank: under {{ MIN_REGION_RECORDS }} records in the two
              windows. Outlined: gone quiet.
            </p>
          </details>
        </div>
      </section>

      <!-- How far to trust it, and how to cite it. -->
      <section class="mt-12 grid gap-12 border-t border-rule pt-10 lg:grid-cols-2">
        <div>
          <h2 class="mb-3 text-lg font-semibold">How far to trust it</h2>
          <dl class="grid grid-cols-[minmax(0,1fr)_auto] text-[15px]">
            <template v-if="data.provenance">
              <dt class="border-b py-2.5">Wild records, before → after</dt>
              <dd class="border-b py-2.5 text-right font-mono">{{ fmt(data.provenance.baseline_wild_records) }} → {{ fmt(data.provenance.recent_wild_records) }}</dd>
              <template v-if="data.provenance.datasets_since_2015 != null">
                <dt class="border-b py-2.5">Datasets since 2015</dt>
                <dd class="border-b py-2.5 text-right font-mono">{{ fmt(data.provenance.datasets_since_2015) }}</dd>
              </template>
              <template v-if="data.provenance.top_dataset_share != null">
                <dt class="border-b py-2.5" :class="data.provenance.top_dataset_share >= TOP_SHARE_WARN && 'text-alert'">
                  Share from one dataset<template v-if="topDataset"> ({{ topDataset }})</template>
                </dt>
                <dd class="border-b py-2.5 text-right font-mono" :class="data.provenance.top_dataset_share >= TOP_SHARE_WARN && 'text-alert'">
                  {{ pct(data.provenance.top_dataset_share) }}
                </dd>
              </template>
              <template v-if="dropout !== null">
                <dt class="border-b py-2.5" :class="dropout >= DROPOUT_WARN && 'text-alert'">Baseline records from sources that stopped</dt>
                <dd class="border-b py-2.5 text-right font-mono" :class="dropout >= DROPOUT_WARN && 'text-alert'">{{ pct(dropout) }}</dd>
              </template>
            </template>
            <template v-if="data.sensitivity">
              <dt class="border-b py-2.5">Sensitive in {{ data.sensitivity.states.join(', ') }}: shown at bioregion scale only</dt>
              <dd class="border-b py-2.5 text-right font-mono">{{ fmt(data.sensitivity.flagged_records) }} rec</dd>
            </template>
            <template v-if="data.withheld_notable_records">
              <dt class="border-b py-2.5">Notable-record findings held back to protect it</dt>
              <dd class="border-b py-2.5 text-right font-mono">{{ fmt(data.withheld_notable_records.findings) }}</dd>
            </template>
          </dl>
          <details v-if="data.concept_members.some((m) => m.records > 0)" class="disclosure mt-2">
            <summary>Records filed under other names</summary>
            <ul class="space-y-1 pb-2 pl-6 text-[15px] text-foreground/80">
              <li v-for="m in data.concept_members.filter((x) => x.records > 0)" :key="m.state_province">
                {{ fmt(m.records) }} as <i>{{ m.member_scientific_name }}</i> in {{ m.state_province }}: {{ m.note }}
              </li>
            </ul>
          </details>
          <p class="mt-3 text-sm text-muted-foreground">
            Signals to check, not a listing assessment. <RouterLink to="/methods#caveats" class="link">Caveats</RouterLink>
          </p>
        </div>

        <div>
          <h2 class="mb-3 text-lg font-semibold">Cite this page</h2>
          <p class="border bg-card p-4 font-mono text-[13px] leading-relaxed text-foreground/90">{{ citation }}</p>
          <div class="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
            <button type="button" class="btn-outline" @click="copyCitation">
              <Check v-if="copied" class="size-4 text-good" aria-hidden="true" />
              <Copy v-else class="size-4" aria-hidden="true" />
              {{ copied ? 'Copied' : 'Copy citation' }}
            </button>
            <CsvLink :href="csvUrl" label="Findings as CSV" />
          </div>
        </div>
      </section>

      <details v-if="data.ai_insights.length" class="disclosure mt-12 border-t pt-4">
        <summary>What the AI analyst said (honours evaluation, not part of the report)</summary>
        <ul class="pl-6">
          <li v-for="a in data.ai_insights" :key="a.insight_id" class="border-b py-3 text-[15px]">
            <RouterLink :to="`/runs/${a.run_id}`" class="text-sm text-muted-foreground hover:underline">
              {{ a.brief }} brief · {{ a.prompt_version }}{{ a.category ? ` · ${a.category}` : ` · ${a.insight_type}` }}{{ a.region ? ` · ${a.region}` : '' }}
            </RouterLink>
            <p>{{ a.summary }}</p>
          </li>
        </ul>
      </details>
    </div>
  </AsyncState>
</template>
