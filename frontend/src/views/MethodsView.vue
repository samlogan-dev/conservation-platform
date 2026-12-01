<script setup lang="ts">
import { computed, nextTick, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { portalApi, type CalculatedParams } from '@/apis/portal'
import { INSIGHT_META, fmt } from '@/lib/insights'
import { useAsync } from '@/lib/useAsync'
import { evaluation as ev, pct as evPct, totalRuns } from '@/lib/evaluation'
import FigureTable from '@/components/FigureTable.vue'
import FeedbackButton from '@/components/FeedbackButton.vue'

/**
 * How each insight is calculated, with the thresholds and windows read from the current run's own
 * parameters (so the text matches the findings), and the caveats that decide how far to trust them.
 * Definitions follow backend/src/analysis/calculated/*.ts.
 */
const route = useRoute()
const { data, loading, error } = useAsync(() => portalApi.summary())
const p = computed<CalculatedParams | null>(() => data.value?.run.params ?? null)

// The sections are static, but the threshold text arriving can move an anchor: re-align once it lands.
watch(data, async () => {
  if (!route.hash) return
  await nextTick()
  document.getElementById(route.hash.slice(1))?.scrollIntoView()
})

const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const years = (w: { start: string; end: string }) =>
  w.start.slice(0, 4) === w.end.slice(0, 4) ? w.start.slice(0, 4) : `${w.start.slice(0, 4)}–${w.end.slice(0, 4)}`
const ratio = (x: number) => x.toFixed(2)
const share = (x: number) => `${Math.round(x * 100)}%`
const km = (m: number) => `${fmt(m / 1000)} km`
const level = (z: number) => ({ 1.645: '90%', 1.96: '95%', 2.576: '99%' } as Record<number, string>)[z] ?? `z = ${z}`

/** The report month's last day, and the start of the silence lookback window (as silentSpecies.ts computes it). */
const reportEnd = computed(() => {
  if (!p.value) return null
  const [y, m] = p.value.reportMonth.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
})
const lookbackStart = computed(() => {
  if (!p.value || !reportEnd.value) return null
  const d = new Date(`${reportEnd.value}T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() - p.value.silentSpecies.lookbackMonths)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
})
const reportMonthName = computed(() =>
  p.value ? new Date(`${p.value.reportMonth}-01T00:00:00Z`).toLocaleDateString('en-AU', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : '',
)

const toc = [
  { id: 'silent_species', text: `1 · ${INSIGHT_META.silent_species.title}` },
  { id: 'range_change', text: `2 · ${INSIGHT_META.range_change.title}` },
  { id: 'reporting_rate', text: `3 · ${INSIGHT_META.reporting_rate.title}` },
  { id: 'co_movement', text: `4 · ${INSIGHT_META.co_movement.title}` },
  { id: 'notable_record', text: `5 · ${INSIGHT_META.notable_record.title}` },
  { id: 'caveats', text: 'Limits that apply to everything' },
  { id: 'evaluation', text: 'How this was evaluated' },
]

const h2 = 'scroll-mt-24 text-xl font-semibold'
const h3 = 'mt-4 text-sm font-semibold'
const list = 'mt-1 list-disc space-y-1 pl-5'
const caveat = 'mt-4 rounded-md border border-warn/40 bg-warn-soft p-3 text-sm'
</script>

<template>
  <div class="grid gap-10 lg:grid-cols-[14rem_minmax(0,1fr)]">
    <aside class="hidden lg:block">
      <nav aria-label="On this page" class="sticky top-24 text-sm">
        <p class="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">On this page</p>
        <ul class="space-y-1.5">
          <li v-for="t in toc" :key="t.id">
            <a :href="`#${t.id}`" class="text-muted-foreground hover:text-foreground hover:underline">{{ t.text }}</a>
          </li>
        </ul>
      </nav>
    </aside>

    <article class="max-w-3xl min-w-0">
      <p class="text-sm font-medium text-brand">Methods</p>
      <h1 class="mt-1 text-3xl font-semibold tracking-tight">How each finding is calculated</h1>
      <div class="mt-3 space-y-3 text-muted-foreground">
        <p>
          The report turns the Atlas of Living Australia’s occurrence records for nationally threatened taxa into five kinds
          of finding. Each is a fixed calculation, the same for every taxon and bioregion, and every threshold and window
          below is read from the parameters stored with the run you are looking at, so the text matches the findings.
        </p>
        <p>
          The records analysed are those that are valid, dated, and not from animal-tracking (telemetry) datasets, from
          January 2015 to the end of September 2026.
          <template v-if="p">
            Insights 2 to 5 need enough data to say anything, so they cover the <strong class="text-foreground">statistical
            tier</strong>: taxa with at least {{ fmt(p.statisticalTierMinRecords) }} records since 2015. The baseline period is
            {{ longDate(p.baseline.start) }} to {{ longDate(p.baseline.end) }}, before the 2019–20 fires.
          </template>
        </p>
        <p class="text-sm">
          These findings flag things worth a look. They are not a listing assessment and should never be read as one.
          <RouterLink to="/how-it-works" class="underline">See the pipeline animated</RouterLink>.
        </p>
      </div>

      <p v-if="loading" class="mt-4 text-sm text-muted-foreground">Loading the run’s parameters…</p>
      <p v-else-if="error || !p" class="mt-4 rounded-md border border-alert/30 bg-alert-soft p-3 text-sm text-alert">
        The run’s parameters couldn’t be loaded just now, so the exact thresholds are missing below. The definitions still hold.
      </p>
      <p v-else class="mt-4 text-xs text-muted-foreground">
        Parameters version <span class="font-mono">{{ p.version }}</span>, report month {{ reportMonthName }}, run
        <span class="font-mono">{{ data?.run.run_id.slice(0, 8) }}</span>.
      </p>

      <!-- 1 -->
      <section class="mt-12">
        <h2 id="silent_species" :class="h2">1 · {{ INSIGHT_META.silent_species.title }}</h2>
        <p class="mt-1 text-muted-foreground">{{ INSIGHT_META.silent_species.question }}</p>
        <h3 :class="h3">How it is calculated</h3>
        <p class="mt-1">
          Every listed taxon in the corpus is considered, including sparse ones: they are the point of this insight. Managed
          populations (fenced havens, reintroductions) count as records here, so a taxon recorded only in a haven is not silent.
        </p>
        <ul v-if="p" :class="list">
          <li>
            <strong>Silent:</strong> no analysable record in the {{ p.silentSpecies.lookbackMonths }} months to the end of the
            report month ({{ longDate(lookbackStart!) }} to {{ longDate(reportEnd!) }}).
          </li>
          <li>
            <strong>Evidence gap:</strong> recorded in that window, but fewer than {{ p.silentSpecies.evidenceGapMaxRecords }}
            analysable records since 2015: too few to judge a trend. The gap in monitoring is itself the finding.
          </li>
          <li>
            <strong>Regional silence:</strong> still recorded somewhere in Australia in the window, but not in an IBRA
            bioregion where it had at least {{ p.silentSpecies.regionalMinBaselineRecords }} records in the baseline period
            ({{ years(p.baseline) }}).
          </li>
        </ul>
        <div :class="caveat">
          <strong>What could make it wrong.</strong> Silence usually means nobody looked, or the records haven’t reached the
          Atlas yet, as often as it means loss. A regional silence can be a survey programme ending. Taxa with no record at
          all since 2015 never entered the corpus, so the most silent taxa of all are invisible here.
        </div>
        <RouterLink to="/insights/silent_species" class="mt-3 inline-block text-sm underline">All silent species and evidence gaps</RouterLink>
      </section>

      <!-- 2 -->
      <section class="mt-12">
        <h2 id="range_change" :class="h2">2 · {{ INSIGHT_META.range_change.title }}</h2>
        <p class="mt-1 text-muted-foreground">{{ INSIGHT_META.range_change.question }}</p>
        <h3 :class="h3">How it is calculated</h3>
        <ul v-if="p" :class="list">
          <li>
            Two equal-length windows: {{ years(p.rangeChange.baselineWindow) }} against {{ years(p.rangeChange.recentWindow) }}.
            Range measures depend on how many years go into them, so the windows are the same length, and 2025–26 are left out
            because their records are still arriving.
          </li>
          <li v-if="p.rangeChange.wildOnly">
            Wild records only: managed populations are left out, because a fenced haven opening is not range expansion.
          </li>
          <li>
            <strong>Area of occupancy (AOO) on a {{ km(p.rangeChange.aooCoarseCellM) }} grid</strong>, from every record: the
            measure the flag is raised on. It is robust to the blurring of sensitive species’ locations.
          </li>
          <li>
            <strong>AOO on a {{ km(p.rangeChange.aooFineCellM) }} grid</strong> (the IUCN criterion B grid), from records
            located to within {{ km(p.rangeChange.aooFineCellM) }} only. It is marked unreliable when fewer than
            {{ share(p.rangeChange.minPreciseShareForFineAoo) }} of records in either window are that precise.
          </li>
          <li><strong>Extent of occurrence (EOO)</strong>, the minimum convex polygon around every record.</li>
          <li>Grids are on the Australian Albers equal-area projection (EPSG:3577).</li>
        </ul>
        <h3 :class="h3">When it is flagged</h3>
        <p v-if="p" class="mt-1">
          A <strong>contraction</strong> is flagged when the {{ km(p.rangeChange.aooCoarseCellM) }} AOO falls by
          {{ share(p.rangeChange.flagChange) }} or more between the windows, and an <strong>expansion</strong> when it rises by
          {{ share(p.rangeChange.flagChange) }} or more (compare IUCN’s 30% threshold), as long as each window has at least
          {{ p.rangeChange.minRecordsPerWindow }} records. Every statistical-tier taxon gets a result, flagged or not.
        </p>
        <p class="mt-2">
          Two checks ride along: the change in national recording effort between the windows, and the share of the taxon’s
          baseline records from datasets that no longer record it. When that share is half or more, the finding is labelled a
          likely artefact.
        </p>
        <div :class="caveat">
          <strong>What could make it wrong.</strong> Every range measure grows with survey effort and these are not
          effort-adjusted: recording roughly doubled between the windows, so a contraction while effort rose is the stronger
          signal, and an expansion may just be more people looking. A dataset ending looks exactly like range loss. These are
          sampled areas, minimums rather than estimates, and are not a criterion B assessment.
        </div>
        <RouterLink to="/insights/range_change" class="mt-3 inline-block text-sm underline">All range-change results</RouterLink>
      </section>

      <!-- 3 -->
      <section class="mt-12">
        <h2 id="reporting_rate" :class="h2">3 · {{ INSIGHT_META.reporting_rate.title }}</h2>
        <p class="mt-1 text-muted-foreground">{{ INSIGHT_META.reporting_rate.question }}</p>
        <h3 :class="h3">How it is calculated</h3>
        <ul v-if="p" :class="list">
          <li>
            The same windows as range change ({{ years(p.rangeChange.baselineWindow) }} against
            {{ years(p.rangeChange.recentWindow) }}){{ p.reportingRate.wildOnly ? ', wild records only' : '' }}.
          </li>
          <li>
            Over the taxon’s footprint (the 0.1° grid cells where it was recorded in either window), the
            <strong>detection rate</strong> is the number of cell-months with a record of the taxon divided by the number of
            cell-months with any record of its group. Groups are birds, mammals, reptiles, amphibians and plants; other taxa
            are read against all recording.
          </li>
          <li>
            Only <strong>consistent sources</strong> count: datasets that recorded the taxon in both windows. A dataset that
            ended would otherwise read as a steep decline.
          </li>
          <li>
            The <strong>detection ratio</strong> is the recent rate divided by the baseline rate, with a
            {{ level(p.reportingRate.z) }} interval for a ratio of two proportions.
          </li>
          <li>
            Results are national for each statistical-tier taxon, plus each taxon–bioregion pair with at least
            {{ p.reportingRate.minRecordsPerWindow }} records in both windows (the input to insight 4).
          </li>
        </ul>
        <h3 :class="h3">When it is flagged</h3>
        <p v-if="p" class="mt-1">
          A <strong>decline</strong> is flagged when the detection ratio is ≤ {{ ratio(p.reportingRate.declineRatio) }} and its
          {{ level(p.reportingRate.z) }} interval excludes 1, and the consistent-source record ratio also fell. An
          <strong>increase</strong> is flagged when the ratio is ≥ {{ ratio(p.reportingRate.increaseRatio) }} (the reciprocal, so the
          two are symmetric) and its interval excludes 1, with the record ratio also up. Both need at least
          {{ p.reportingRate.minDetectionsPerWindow }} detections (cell-months) in each window.
        </p>
        <div :class="caveat">
          <strong>What could make it wrong.</strong> A reporting rate is the nearest occurrence data gets to a trend, but it is
          not a population count. Effort for a whole group may not be effort that could have found this taxon (a nocturnal
          frog among daytime frog surveys). More effort per visit raises detection for intensively watched groups. A 0.1°
          cell straddling two bioregions counts its full effort in each.
        </div>
        <RouterLink to="/insights/reporting_rate" class="mt-3 inline-block text-sm underline">All reporting-rate results</RouterLink>
      </section>

      <!-- 4 -->
      <section class="mt-12">
        <h2 id="co_movement" :class="h2">4 · {{ INSIGHT_META.co_movement.title }}</h2>
        <p class="mt-1 text-muted-foreground">{{ INSIGHT_META.co_movement.question }}</p>
        <h3 :class="h3">How it is calculated</h3>
        <p class="mt-1">
          Built on insight 3’s bioregion results. For each IBRA bioregion: how many threatened taxa were assessed, how many
          declined and how many increased. The expected share is the share of all assessed taxon–bioregion pairs nationally
          that moved that way, so a bioregion is not flagged just for having many taxa assessed.
        </p>
        <h3 :class="h3">When it is flagged</h3>
        <p v-if="p" class="mt-1">
          A <strong>co-decline</strong> is flagged when at least {{ p.coMovement.minTaxa }} taxa declined and an exact binomial
          test against the national share gives p &lt; {{ p.coMovement.alpha }}; a <strong>co-increase</strong> likewise for
          increases. A Benjamini–Hochberg q-value across bioregions is shown beside p, so the multiple-testing burden is visible.
        </p>
        <div :class="caveat">
          <strong>What could make it wrong.</strong> The test treats taxa as independent, which co-occurring species recorded
          by the same surveys are not, and about 70 bioregions are tested in each direction. Read p as a screen, not an
          inference. Range change is national only and does not enter here. About 15% of threatened records are offshore and
          fall in no bioregion.
        </div>
        <RouterLink to="/regions" class="mt-3 inline-block text-sm underline">All bioregions</RouterLink>
      </section>

      <!-- 5 -->
      <section class="mt-12">
        <h2 id="notable_record" :class="h2">5 · {{ INSIGHT_META.notable_record.title }}</h2>
        <p class="mt-1 text-muted-foreground">{{ INSIGHT_META.notable_record.question }}</p>
        <h3 :class="h3">How it is calculated</h3>
        <p class="mt-1">
          Records from the report month<template v-if="p"> ({{ reportMonthName }})</template> for statistical-tier taxa are
          checked against everything recorded for the taxon before that month, back to 2015, so the known range keeps up
          with what is already known. Records are grouped by taxon and bioregion: one observer logging the same bird five
          times is one finding with five records.
        </p>
        <ul v-if="p" :class="list">
          <li>
            <strong>Outside range:</strong> more than {{ fmt(p.notableRecords.outsideRangeKm) }} km from every earlier record
            of the taxon (animal-tracking data excluded from the comparison).
          </li>
          <li><strong>New bioregion:</strong> in an IBRA bioregion with no earlier record of the taxon since 2015.</li>
          <li>
            <strong>Out of season:</strong> in a calendar month holding less than
            {{ share(p.notableRecords.outOfSeasonMaxShare) }} of the taxon’s baseline records, judged only for taxa with at
            least {{ fmt(p.notableRecords.seasonMinBaselineRecords) }} baseline records.
          </li>
        </ul>
        <p class="mt-2">
          Records from managed populations are kept and labelled: a reintroduction outside the known range is real news, but
          different news.
        </p>
        <div :class="caveat">
          <strong>What could make it wrong.</strong> A far-flung record is as often a misidentification or a wrong coordinate
          as a discovery: verify before acting. The latest month is the least complete, and generalised locations for
          sensitive species can push a record across a boundary.
        </div>
        <RouterLink to="/insights/notable_record" class="mt-3 inline-block text-sm underline">All notable records</RouterLink>
      </section>

      <!-- Caveats -->
      <section class="mt-12">
        <h2 id="caveats" :class="h2">Limits that apply to everything</h2>
        <dl class="mt-3 space-y-4">
          <div>
            <dt class="font-semibold">Sampling bias</dt>
            <dd class="text-muted-foreground">
              Occurrence records measure where and when people looked as much as where species are. Recording clusters near
              towns, roads and popular sites, and shifts with programmes and apps. Only the reporting-rate insight adjusts
              for effort, and only for effort on the same group in the same places.
            </dd>
          </div>
          <div>
            <dt class="font-semibold">Publication lag</dt>
            <dd class="text-muted-foreground">
              Datasets reach the Atlas months to a year or more after the fact, so the latest months are still filling in.
              That is why trends and ranges compare settled windows<template v-if="p"> ending in {{ p.rangeChange.recentWindow.end.slice(0, 4) }}</template>,
              and why a recent silence may only be records not yet loaded.
            </dd>
          </div>
          <div>
            <dt class="font-semibold">Managed populations</dt>
            <dd class="text-muted-foreground">
              Fenced havens, captive-bred releases and reintroductions are identified by dataset and by taxon and state.
              They are excluded from range and reporting-rate figures, counted for silence, and labelled on notable records.
              The identification is incomplete; tell us where it is wrong.
            </dd>
          </div>
          <div>
            <dt class="font-semibold">Generalised coordinates</dt>
            <dd class="text-muted-foreground">
              The Atlas blurs the locations of sensitive species, often to about 10 km, and many records state no precision
              at all. Measures are chosen to survive that (the 10 km grid, EOO), and the 2 km grid is marked when too few
              records are precise. A blurred record can still land in the neighbouring bioregion.
            </dd>
          </div>
          <div>
            <dt class="font-semibold">Telemetry excluded</dt>
            <dd class="text-muted-foreground">
              Animal-tracking datasets (satellite tags, acoustic receivers) are left out of every count: one tagged animal can
              yield thousands of points.
            </dd>
          </div>
          <div>
            <dt class="font-semibold">Status and taxonomy are the Atlas’s</dt>
            <dd class="text-muted-foreground">
              National (EPBC) status and taxon concepts are as the Atlas attaches them to the download. Splits, lumps and
              recent listings may not be reflected.
            </dd>
          </div>
          <div class="rounded-md border border-alert/30 bg-alert-soft p-3">
            <dt class="font-semibold text-alert">Not a listing assessment</dt>
            <dd class="mt-0.5">
              These are flags for someone who knows the species or place to look at. They are not population estimates,
              not IUCN or EPBC assessments, and not evidence on their own for a change in status. If one is wrong, that is
              exactly what we need to hear.
            </dd>
          </div>
        </dl>
        <div class="mt-4">
          <FeedbackButton :context="{ subject: 'Methods' }" label="Comment on the method" variant="outline" />
        </div>
      </section>

      <!-- Evaluation -->
      <section class="mt-12">
        <h2 id="evaluation" :class="h2">How this was evaluated</h2>
        <p class="mt-1 text-sm font-medium text-brand">Honours research, UTS</p>
        <div class="mt-2 space-y-3">
          <p>
            The platform began as a UTS Honours project asking how well an AI analyst could do this reporting. Claude, given
            read-only SQL access to the same database, answered three briefs {{ ev.briefs.guided.runs.length }} times each
            ({{ totalRuns }} runs), and every run was scored against these calculated findings.
          </p>
          <ul :class="list">
            <li>
              Given the five definitions, it reproduced the calculated figures almost exactly
              ({{ evPct(ev.briefs.guided.reproduction?.figure_agreement.mean, 1) }} agreement, all headline counts exact).
            </li>
            <li>
              Given only the insights’ names, so choosing its own method, figure agreement fell to
              {{ evPct(ev.briefs.named.reproduction?.figure_agreement.mean) }}.
            </li>
            <li>
              Asked an open question, it surfaced about {{ evPct(ev.briefs.open.discovery_recall_by_key.mean) }} of the
              calculated top findings, with little overlap between runs, though what it did claim was well grounded.
            </li>
          </ul>
          <p>
            That is why the report rests on fixed, published definitions rather than an analyst’s judgement, AI or human,
            and why the definitions are open here for you to challenge.
          </p>
        </div>
        <div class="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <RouterLink to="/evaluation" class="underline">Full evaluation results</RouterLink>
          <RouterLink to="/how-it-works" class="underline">How it works, animated</RouterLink>
          <RouterLink to="/data" class="underline">Data &amp; citation</RouterLink>
        </div>
      </section>

      <details v-if="p" class="mt-12 text-sm">
        <summary class="cursor-pointer text-muted-foreground">Every parameter in this run (version {{ p.version }})</summary>
        <div class="mt-2 rounded-md border bg-muted/40 p-3">
          <FigureTable :data="p as unknown as Record<string, any>" />
        </div>
      </details>
    </article>
  </div>
</template>
