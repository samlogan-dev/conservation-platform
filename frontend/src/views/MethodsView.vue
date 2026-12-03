<script setup lang="ts">
import { computed, nextTick, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { portalApi, type CalculatedParams } from '@/apis/portal'
import { INSIGHT_META, fmt } from '@/lib/insights'
import { useAsync } from '@/lib/useAsync'
import { evaluation as ev, pct as evPct, totalRuns } from '@/lib/evaluation'
import FigureTable from '@/components/FigureTable.vue'
import FeedbackButton from '@/components/FeedbackButton.vue'
import PageHeader from '@/components/PageHeader.vue'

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
  { id: 'silent_species', text: INSIGHT_META.silent_species.title },
  { id: 'range_change', text: INSIGHT_META.range_change.title },
  { id: 'reporting_rate', text: INSIGHT_META.reporting_rate.title },
  { id: 'co_movement', text: INSIGHT_META.co_movement.title },
  { id: 'notable_record', text: INSIGHT_META.notable_record.title },
  { id: 'caveats', text: 'Limits on everything' },
  { id: 'evaluation', text: 'How this was evaluated' },
]

/** Each finding as one ledger block: its rule and its main weakness up front, the full calculation folded. */
const section = 'grid scroll-mt-24 gap-x-10 gap-y-4 border-b py-10 lg:grid-cols-[13.75rem_minmax(0,1fr)]'
const h2 = 'text-xl font-semibold'
const term = 'text-sm text-muted-foreground'
const list = 'list-disc space-y-1.5 pl-5'
const full = 'space-y-3 pb-2 pl-6 text-[15px] text-foreground/85'
const seeAll = 'link mt-4 inline-block text-[15px]'

/** The limits that apply to every finding: the gist always visible, the explanation folded. */
const caveats = [
  {
    title: 'Sampling bias',
    gist: 'Records show where people looked as much as where species are.',
    more: 'Recording clusters near towns, roads and popular sites, and shifts with programmes and apps. Only the reporting-rate finding adjusts for effort, and only for effort on the same group in the same places.',
  },
  {
    title: 'Publication lag',
    gist: 'The latest months are still filling in.',
    more: 'Datasets reach the Atlas months to a year or more after the fact. That is why trends and ranges compare settled windows, and why a recent silence may only be records not yet loaded.',
  },
  {
    title: 'Managed populations',
    gist: 'Havens and reintroductions are left out of range and trend figures.',
    more: 'Fenced havens, captive-bred releases and reintroductions are identified by dataset and by taxon and state. They are excluded from range and reporting-rate figures, counted for silence, and labelled on notable records. The identification is incomplete: tell us where it is wrong.',
  },
  {
    title: 'Generalised coordinates',
    gist: 'Sensitive species’ locations are blurred, often to about 10 km.',
    more: 'Many records state no precision at all. Measures are chosen to survive that (the 10 km grid, EOO), and the 2 km grid is marked when too few records are precise. A blurred record can still land in the neighbouring bioregion.',
  },
  {
    title: 'Telemetry excluded',
    gist: 'Animal-tracking data is left out of every count.',
    more: 'Satellite tags and acoustic receivers are excluded because one tagged animal can yield thousands of points.',
  },
  {
    title: 'Status and taxonomy are the Atlas’s',
    gist: 'National status and names are as the Atlas attaches them.',
    more: 'Splits, lumps and recent listings may not be reflected. Curated fixes to names are applied where we know of them.',
  },
]
</script>

<template>
  <div class="pb-16">
    <PageHeader
      title="How each finding is calculated"
      :meta="p ? `Parameters ${p.version}  /  report month ${reportMonthName}  /  run ${data?.run.run_id.slice(0, 8)}` : undefined"
    >
      <p class="mt-3 max-w-3xl text-[17px] text-foreground/80">
        Five fixed calculations, the same for every taxon and bioregion. Every threshold below is read from the run itself,
        so the text matches the findings. They flag things worth a look; they are not a listing assessment.
      </p>
      <template #actions>
        <FeedbackButton :context="{ subject: 'Methods' }" label="Comment on the method" variant="outline" />
        <RouterLink to="/how-it-works" class="btn-outline">See it animated</RouterLink>
      </template>
    </PageHeader>

    <p v-if="loading" class="mt-6 font-mono text-sm text-muted-foreground">Loading the run’s parameters…</p>
    <p v-else-if="error || !p" class="mt-6 border border-alert/40 bg-alert-soft p-3 text-[15px] text-alert">
      The run’s parameters couldn’t be loaded just now, so the exact thresholds are missing below. The definitions still hold.
    </p>

    <div class="grid gap-10 lg:grid-cols-[minmax(0,1fr)_12rem]">
      <div class="min-w-0">
        <!-- 1 -->
        <section id="silent_species" :class="section">
          <h2 :class="h2">{{ INSIGHT_META.silent_species.title }}</h2>
          <div>
            <dl class="space-y-4 text-[17px]">
              <div>
                <dt :class="term">Flagged when</dt>
                <dd v-if="p">
                  No record in the {{ p.silentSpecies.lookbackMonths }} months to {{ longDate(reportEnd!) }}. An
                  <em>evidence gap</em> is a taxon recorded in that time but with under {{ p.silentSpecies.evidenceGapMaxRecords }}
                  records since 2015; a <em>regional silence</em> is none in a bioregion that had
                  {{ p.silentSpecies.regionalMinBaselineRecords }}+ records in {{ years(p.baseline) }}.
                </dd>
              </div>
              <div>
                <dt :class="term">Could be wrong when</dt>
                <dd>Nobody looked, or the records haven’t reached the Atlas yet. Silence is as often that as loss.</dd>
              </div>
            </dl>
            <details class="disclosure mt-4">
              <summary>Full calculation</summary>
              <div :class="full">
                <p>
                  Every listed taxon in the corpus is considered, including sparse ones: they are the point of this finding.
                  Managed populations count as records here, so a taxon recorded only in a haven is not silent.
                </p>
                <ul v-if="p" :class="list">
                  <li><strong>Silent:</strong> no analysable record from {{ longDate(lookbackStart!) }} to {{ longDate(reportEnd!) }}.</li>
                  <li><strong>Evidence gap:</strong> recorded in that window, but fewer than {{ p.silentSpecies.evidenceGapMaxRecords }} records since 2015. The gap in monitoring is itself the finding.</li>
                  <li><strong>Regional silence:</strong> recorded somewhere in Australia in the window, but not in an IBRA bioregion where it had at least {{ p.silentSpecies.regionalMinBaselineRecords }} records in {{ years(p.baseline) }}.</li>
                </ul>
                <p>
                  A regional silence can be a survey programme ending. Taxa with no record at all since 2015 never entered the
                  corpus, so the most silent taxa of all are invisible here.
                </p>
              </div>
            </details>
            <RouterLink to="/insights/silent_species" :class="seeAll">All silent species and evidence gaps</RouterLink>
          </div>
        </section>

        <!-- 2 -->
        <section id="range_change" :class="section">
          <h2 :class="h2">{{ INSIGHT_META.range_change.title }}</h2>
          <div>
            <dl class="space-y-4 text-[17px]">
              <div>
                <dt :class="term">Flagged when</dt>
                <dd v-if="p">
                  Area of occupancy on the {{ km(p.rangeChange.aooCoarseCellM) }} grid falls (<em>contraction</em>) or rises
                  (<em>expansion</em>) by {{ share(p.rangeChange.flagChange) }} or more, {{ years(p.rangeChange.baselineWindow) }}
                  against {{ years(p.rangeChange.recentWindow) }}, with {{ p.rangeChange.minRecordsPerWindow }}+ records in each.
                </dd>
              </div>
              <div>
                <dt :class="term">Could be wrong when</dt>
                <dd>Survey effort changed. Recording roughly doubled between the windows, and a dataset ending looks exactly like range loss.</dd>
              </div>
            </dl>
            <details class="disclosure mt-4">
              <summary>Full calculation</summary>
              <div :class="full">
                <ul v-if="p" :class="list">
                  <li>Two equal-length windows, because range measures depend on how many years go into them. 2025–26 are left out because their records are still arriving.</li>
                  <li v-if="p.rangeChange.wildOnly">Wild records only: a fenced haven opening is not range expansion.</li>
                  <li><strong>AOO on a {{ km(p.rangeChange.aooCoarseCellM) }} grid</strong>, from every record: the measure the flag is raised on, robust to blurred locations.</li>
                  <li><strong>AOO on a {{ km(p.rangeChange.aooFineCellM) }} grid</strong> (IUCN criterion B), from records located to within {{ km(p.rangeChange.aooFineCellM) }} only; marked unreliable when under {{ share(p.rangeChange.minPreciseShareForFineAoo) }} of records in either window are that precise.</li>
                  <li><strong>Extent of occurrence</strong>: the minimum convex polygon around every record.</li>
                  <li>Grids on the Australian Albers equal-area projection (EPSG:3577).</li>
                </ul>
                <p>
                  Two checks ride along: the change in national recording effort, and the share of the taxon’s baseline records
                  from datasets that no longer record it. At half or more, the finding is labelled a likely artefact.
                </p>
                <p>
                  None of this is effort-adjusted, so a contraction while effort rose is the stronger signal and an expansion may
                  just be more people looking. These are sampled areas, minimums rather than estimates, and not a criterion B
                  assessment.
                </p>
              </div>
            </details>
            <RouterLink to="/insights/range_change" :class="seeAll">All range-change results</RouterLink>
          </div>
        </section>

        <!-- 3 -->
        <section id="reporting_rate" :class="section">
          <h2 :class="h2">{{ INSIGHT_META.reporting_rate.title }}</h2>
          <div>
            <dl class="space-y-4 text-[17px]">
              <div>
                <dt :class="term">Flagged when</dt>
                <dd v-if="p">
                  The taxon is found in a share of its group’s survey effort that fell to {{ ratio(p.reportingRate.declineRatio) }}× or
                  less (<em>decline</em>) or rose to {{ ratio(p.reportingRate.increaseRatio) }}× or more (<em>increase</em>), with the
                  {{ level(p.reportingRate.z) }} interval excluding no change and {{ p.reportingRate.minDetectionsPerWindow }}+
                  detections in each window.
                </dd>
              </div>
              <div>
                <dt :class="term">Could be wrong when</dt>
                <dd>Effort on its group couldn’t have found it, such as daytime frog surveys for a nocturnal frog.</dd>
              </div>
            </dl>
            <details class="disclosure mt-4">
              <summary>Full calculation</summary>
              <div :class="full">
                <ul v-if="p" :class="list">
                  <li>The same windows as range change{{ p.reportingRate.wildOnly ? ', wild records only' : '' }}.</li>
                  <li>Over the taxon’s footprint (0.1° cells where it was recorded in either window), the <strong>detection rate</strong> is cell-months with a record of it divided by cell-months with any record of its group (birds, mammals, reptiles, amphibians, plants; other taxa against all recording).</li>
                  <li>Only <strong>consistent sources</strong> count: datasets that recorded the taxon in both windows. A dataset that ended would otherwise read as a steep decline.</li>
                  <li>The <strong>detection ratio</strong> is the recent rate over the baseline rate, with a {{ level(p.reportingRate.z) }} interval for a ratio of two proportions. The consistent-source record ratio must move the same way.</li>
                  <li>Results are national for each statistical-tier taxon, plus each taxon–bioregion pair with {{ p.reportingRate.minRecordsPerWindow }}+ records in both windows (the input to co-movement).</li>
                </ul>
                <p>
                  A reporting rate is the nearest occurrence data gets to a trend, but it is not a population count. More effort per
                  visit raises detection for intensively watched groups, and a cell straddling two bioregions counts its full effort
                  in each.
                </p>
              </div>
            </details>
            <RouterLink to="/insights/reporting_rate" :class="seeAll">All reporting-rate results</RouterLink>
          </div>
        </section>

        <!-- 4 -->
        <section id="co_movement" :class="section">
          <h2 :class="h2">{{ INSIGHT_META.co_movement.title }}</h2>
          <div>
            <dl class="space-y-4 text-[17px]">
              <div>
                <dt :class="term">Flagged when</dt>
                <dd v-if="p">
                  At least {{ p.coMovement.minTaxa }} threatened taxa in a bioregion moved one way and an exact binomial test
                  against the national share gives p &lt; {{ p.coMovement.alpha }}. The q-value beside it allows for testing every
                  bioregion: below {{ p.coMovement.alpha }} is the stronger signal.
                </dd>
              </div>
              <div>
                <dt :class="term">Could be wrong when</dt>
                <dd>Species share surveys. The test treats taxa as independent, so read it as a screen, not proof.</dd>
              </div>
            </dl>
            <details class="disclosure mt-4">
              <summary>Full calculation</summary>
              <div :class="full">
                <p>
                  Built on the reporting-rate results by bioregion: how many threatened taxa were assessed, how many declined and
                  how many increased. The expected share is the share of all assessed taxon–bioregion pairs nationally that moved
                  that way, so a bioregion is not flagged just for having many taxa.
                </p>
                <p>
                  About 70 bioregions are tested in each direction, hence the Benjamini–Hochberg q-value. Range change is national
                  only and does not enter here. About 15% of threatened records are offshore and fall in no bioregion.
                </p>
              </div>
            </details>
            <RouterLink to="/regions" :class="seeAll">All bioregions</RouterLink>
          </div>
        </section>

        <!-- 5 -->
        <section id="notable_record" :class="section">
          <h2 :class="h2">{{ INSIGHT_META.notable_record.title }}</h2>
          <div>
            <dl class="space-y-4 text-[17px]">
              <div>
                <dt :class="term">Flagged when</dt>
                <dd v-if="p">
                  A record from {{ reportMonthName }} lies more than {{ fmt(p.notableRecords.outsideRangeKm) }} km from every earlier
                  record of the taxon, falls in a bioregion new to it, or in a month holding under
                  {{ share(p.notableRecords.outOfSeasonMaxShare) }} of its baseline records.
                </dd>
              </div>
              <div>
                <dt :class="term">Could be wrong when</dt>
                <dd>It’s a misidentification or a wrong coordinate, which is as likely as a discovery. Verify before citing.</dd>
              </div>
            </dl>
            <details class="disclosure mt-4">
              <summary>Full calculation</summary>
              <div :class="full">
                <p>
                  Report-month records for statistical-tier taxa are checked against everything recorded for the taxon before
                  that month, back to 2015. Records are grouped by taxon and bioregion: one observer logging the same bird five
                  times is one finding with five records. Animal-tracking data is excluded from the comparison.
                </p>
                <p v-if="p">
                  Out of season is judged only for taxa with {{ fmt(p.notableRecords.seasonMinBaselineRecords) }}+ baseline
                  records. Managed-population records are kept and labelled: a reintroduction outside the range is real news, but
                  different news. Notable records of protected taxa are held back.
                </p>
              </div>
            </details>
            <RouterLink to="/insights/notable_record" :class="seeAll">All notable records</RouterLink>
          </div>
        </section>

        <!-- Caveats -->
        <section id="caveats" :class="section">
          <h2 :class="h2">Limits on everything</h2>
          <div>
            <p class="text-[17px]">
              <strong class="font-medium text-alert">Not a listing assessment.</strong> These are flags for someone who knows the
              species or place to look at: not population estimates, not IUCN or EPBC assessments, and not on their own evidence
              for a change in status.
            </p>
            <ul class="mt-5 border-t">
              <li v-for="c in caveats" :key="c.title" class="border-b">
                <details class="group">
                  <summary class="flex cursor-pointer list-none flex-wrap items-baseline gap-x-6 gap-y-1 py-3.5 hover:bg-muted/50 [&::-webkit-details-marker]:hidden">
                    <span class="w-52 shrink-0 text-[15px] font-medium">{{ c.title }}</span>
                    <span class="min-w-0 flex-1 text-[15px] text-foreground/85">{{ c.gist }}</span>
                    <span class="w-6 text-center font-mono text-lg text-brand group-open:hidden" aria-hidden="true">+</span>
                    <span class="hidden w-6 text-center font-mono text-lg text-brand group-open:inline" aria-hidden="true">−</span>
                  </summary>
                  <p class="pb-4 text-[15px] text-foreground/80 sm:pl-58">{{ c.more }}</p>
                </details>
              </li>
            </ul>
          </div>
        </section>

        <!-- Evaluation -->
        <section id="evaluation" :class="section">
          <h2 :class="h2">How this was evaluated</h2>
          <div>
            <p class="text-[17px]">
              A UTS Honours project asked whether an AI analyst could do this reporting. It matched the figures when given these
              definitions, but drifted when left to choose its own method. So the report rests on fixed, published definitions.
            </p>
            <details class="disclosure mt-4">
              <summary>What it found</summary>
              <div :class="full">
                <p>
                  Claude, with read-only SQL access to the same database, answered three briefs
                  {{ ev.briefs.guided.runs.length }} times each ({{ totalRuns }} runs), and every run was scored against these
                  calculated findings.
                </p>
                <ul :class="list">
                  <li>Given the five definitions: {{ evPct(ev.briefs.guided.reproduction?.figure_agreement.mean, 1) }} figure agreement, all headline counts exact.</li>
                  <li>Given only the findings’ names: figure agreement fell to {{ evPct(ev.briefs.named.reproduction?.figure_agreement.mean) }}.</li>
                  <li>Asked an open question: it surfaced about {{ evPct(ev.briefs.open.discovery_recall_by_key.mean) }} of the calculated top findings, with little overlap between runs, though what it claimed was well grounded.</li>
                </ul>
              </div>
            </details>
            <RouterLink to="/evaluation" :class="seeAll">Full evaluation results</RouterLink>
          </div>
        </section>

        <details v-if="p" class="disclosure mt-8">
          <summary>Every parameter in this run (version {{ p.version }})</summary>
          <div class="mt-2 border bg-card p-4">
            <FigureTable :data="p as unknown as Record<string, any>" />
          </div>
        </details>
      </div>

      <aside class="hidden lg:block">
        <nav aria-label="On this page" class="sticky top-24 pt-10 text-sm">
          <ul class="space-y-2 border-l pl-4">
            <li v-for="t in toc" :key="t.id">
              <a :href="`#${t.id}`" class="text-muted-foreground hover:text-foreground hover:underline">{{ t.text }}</a>
            </li>
          </ul>
        </nav>
      </aside>
    </div>
  </div>
</template>
