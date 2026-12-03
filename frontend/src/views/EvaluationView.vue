<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { portalApi } from '@/apis/portal'
import { fmt } from '@/lib/insights'
import { useAsync } from '@/lib/useAsync'
import PageHeader from '@/components/PageHeader.vue'
import { BRIEFS, BRIEF_TEXT, FINDING_SETS, ci, evaluation as ev, pct, totalRuns, type Mean, type Share } from '@/lib/evaluation'

/**
 * The honours evaluation: the AI arm against the calculated arm, from the frozen summary
 * (lib/evaluationSummary.json), so it does not depend on the AI runs being in the database.
 * The manual-route baseline still comes from the API and is left out when it is unavailable.
 */
const baseline = useAsync(() => portalApi.baseline())
const b = computed(() => baseline.data.value?.baseline ?? null)
const perUnit = (p: Record<string, number>) =>
  Object.entries(p)
    .map(([k, v]) => `${v} ${v === 1 ? k.replace(/s$/, '') : k}`)
    .join(', ')

const mean = (m: Mean | undefined, digits = 0) => (m ? `${pct(m.mean, digits)}` : '—')
const share = (s: Share | undefined, digits = 0) => (s ? `${pct(s.p, digits)}` : '—')
const shareDetail = (s: Share | undefined, digits = 0) => (s ? `${fmt(s.k)}/${fmt(s.n)}, 95% CI ${ci(s.ci95, digits)}` : 'not asked')
const meanDetail = (m: Mean | undefined, digits = 0) => (m ? `95% CI ${ci(m.ci95, digits)}, ${m.n} runs` : 'not asked')

/** The headline table: one row per measure, one column per brief. */
const rows = computed(() => [
  {
    label: 'Headline counts exact',
    note: 'Corpus-wide counts (silent taxa, contractions, …) matching the calculated arm exactly.',
    cells: BRIEFS.map((k) => ({ v: share(ev.briefs[k].reproduction?.headline_counts_exact), d: shareDetail(ev.briefs[k].reproduction?.headline_counts_exact) })),
  },
  {
    label: 'Figures agreeing',
    note: 'Per-taxon figures that agree with the calculated arm’s for the same taxon.',
    cells: BRIEFS.map((k) => ({ v: mean(ev.briefs[k].reproduction?.figure_agreement, 1), d: meanDetail(ev.briefs[k].reproduction?.figure_agreement) })),
  },
  {
    label: 'Flags agreeing',
    note: 'Taxon and regional findings whose flag matches the calculated arm’s.',
    cells: BRIEFS.map((k) => ({ v: share(ev.briefs[k].flag_agreement?.pooled, 1), d: shareDetail(ev.briefs[k].flag_agreement?.pooled) })),
  },
  {
    label: 'Discovery',
    note: 'Share of the calculated arm’s top findings the AI surfaced.',
    cells: BRIEFS.map((k) => ({ v: mean(ev.briefs[k].discovery_recall_by_key), d: meanDetail(ev.briefs[k].discovery_recall_by_key) })),
  },
  {
    label: 'Numbers grounded',
    note: 'Numbers that re-run from the AI’s own logged queries.',
    cells: BRIEFS.map((k) => ({ v: share(ev.briefs[k].grounding.numbers, 1), d: shareDetail(ev.briefs[k].grounding.numbers, 1) })),
  },
  {
    label: 'Beyond the calculated arm',
    note: 'Findings on taxa or regions the calculated arm does not flag.',
    cells: BRIEFS.map((k) => ({ v: share(ev.briefs[k].coverage.beyond, 1), d: shareDetail(ev.briefs[k].coverage.beyond, 1) })),
  },
  {
    label: 'Run-to-run consistency',
    note: 'Overlap (Jaccard) of the taxa reported, between pairs of runs of the same brief.',
    cells: BRIEFS.map((k) => ({ v: mean(ev.briefs[k].consistency.taxa_jaccard), d: `${ev.briefs[k].consistency.taxa_in_every_run} of ${ev.briefs[k].consistency.taxa_reported} taxa in every run` })),
  },
  {
    label: 'Cost per run',
    note: 'Estimated API cost, US dollars.',
    cells: BRIEFS.map((k) => ({ v: `$${ev.briefs[k].cost_usd.mean.toFixed(2)}`, d: `${fmt(ev.briefs[k].insights_per_run.mean)} findings a run` })),
  },
])

const diffs = [
  { key: 'guided_minus_named', text: 'Guided over named' },
  { key: 'named_minus_open', text: 'Named over open' },
  { key: 'guided_minus_open', text: 'Guided over open' },
]
const created = new Date(ev.created_at).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Australia/Sydney' })
</script>

<template>
  <div class="pb-16">
    <PageHeader
      title="How this was evaluated"
      :crumbs="[{ to: '/methods#evaluation', label: 'Methods' }]"
      :meta="`Honours research, UTS  /  ${totalRuns} AI runs scored  /  summarised ${created}`"
    >
      <p class="mt-3 max-w-3xl text-[17px] text-foreground/80">
        Could an AI analyst do this reporting? Claude, with read-only SQL access to the same database, was compared with the
        calculated pipeline, which is the reference here, not the truth. The report itself uses the calculated pipeline only.
      </p>
    </PageHeader>

    <section class="grid gap-x-10 gap-y-4 border-b py-10 lg:grid-cols-[13.75rem_minmax(0,1fr)]">
      <h2 class="text-xl font-semibold">What it found</h2>
      <ul class="max-w-3xl space-y-3 text-[17px]">
        <li>
          Given the definitions, it reproduced the figures almost exactly
          (<span class="font-mono">{{ mean(ev.briefs.guided.reproduction?.figure_agreement, 1) }}</span>). Left to choose its own
          method, agreement fell to <span class="font-mono">{{ mean(ev.briefs.named.reproduction?.figure_agreement) }}</span>: the
          definitions, not the analyst, carry the result.
        </li>
        <li>
          Asked an open question, it surfaced about <span class="font-mono">{{ mean(ev.briefs.open.discovery_recall_by_key) }}</span>
          of the calculated top findings, and different runs reported different taxa. What it did report was well grounded.
        </li>
        <li>
          So the report rests on fixed, versioned definitions, all on <RouterLink to="/methods" class="link">Methods</RouterLink>.
        </li>
      </ul>
    </section>

    <section class="py-10">
      <div class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 class="text-xl font-semibold">Results by brief</h2>
        <details class="disclosure">
          <summary>What each brief asked</summary>
          <ul class="max-w-xl space-y-1 pb-2 pl-6 text-[15px] text-foreground/80">
            <li v-for="k in BRIEFS" :key="k"><strong class="font-medium capitalize">{{ k }}:</strong> {{ BRIEF_TEXT[k] }}. Run {{ ev.briefs[k].runs.length }} times.</li>
          </ul>
        </details>
      </div>
      <div class="mt-4 overflow-x-auto">
        <table class="w-full min-w-[44rem] border-collapse text-[15px]">
          <thead>
            <tr class="border-b border-rule text-left text-[13px] text-muted-foreground">
              <th scope="col" class="py-2.5 pr-4 font-normal">Measure</th>
              <th v-for="k in BRIEFS" :key="k" scope="col" class="py-2.5 pr-4 font-normal capitalize">{{ k }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in rows" :key="r.label" class="border-b align-top">
              <td class="max-w-72 py-3 pr-4">
                <div class="font-medium">{{ r.label }}</div>
                <div class="text-sm text-muted-foreground">{{ r.note }}</div>
              </td>
              <td v-for="(c, k) in r.cells" :key="k" class="py-3 pr-4">
                <div class="font-mono text-lg">{{ c.v }}</div>
                <div class="text-[13px] text-muted-foreground">{{ c.d }}</div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="mt-3 text-sm text-muted-foreground">The open brief wasn’t asked to reproduce the five findings, so reproduction and flag agreement don’t apply to it.</p>
    </section>

    <div class="border-t">
      <details class="disclosure border-b py-2">
        <summary>Discovery by kind of finding</summary>
        <div class="pb-6 pl-6">
          <p class="mb-3 text-[15px] text-muted-foreground">Share of the calculated arm’s top findings of each kind that the AI surfaced, pooled over runs.</p>
          <div class="overflow-x-auto">
            <table class="w-full max-w-3xl border-collapse text-[15px]">
              <thead>
                <tr class="border-b border-rule text-left text-[13px] text-muted-foreground">
                  <th scope="col" class="py-2.5 pr-4 font-normal">Finding</th>
                  <th v-for="k in BRIEFS" :key="k" scope="col" class="py-2.5 pr-4 font-normal capitalize">{{ k }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(text, set) in FINDING_SETS" :key="set" class="border-b">
                  <td class="py-2 pr-4">{{ text }}</td>
                  <td v-for="k in BRIEFS" :key="k" class="py-2 pr-4 font-mono" :title="shareDetail(ev.briefs[k].discovery_by_set[set]?.by_key)">
                    {{ share(ev.briefs[k].discovery_by_set[set]?.by_key) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <ul class="mt-3 space-y-1 text-[15px]">
            <li v-for="d in diffs" :key="d.key">
              {{ d.text }}: <span class="font-mono">+{{ Math.round((ev.discovery_recall_differences[d.key]?.diff ?? 0) * 100) }} pts</span>
              <span class="text-muted-foreground">(95% CI {{ ci(ev.discovery_recall_differences[d.key]?.ci95) }})</span>
            </li>
          </ul>
        </div>
      </details>

      <details class="disclosure border-b py-2">
        <summary>Checked by hand</summary>
        <div class="pb-6 pl-6">
          <p class="mb-3 text-[15px] text-muted-foreground">Findings beyond the calculated arm, adjudicated against the records.</p>
          <div class="overflow-x-auto">
            <table class="w-full max-w-3xl border-collapse text-[15px]">
              <thead>
                <tr class="border-b border-rule text-left text-[13px] text-muted-foreground">
                  <th scope="col" class="py-2.5 pr-4 font-normal">Brief</th>
                  <th scope="col" class="py-2.5 pr-4 font-normal">Checked</th>
                  <th scope="col" class="py-2.5 pr-4 font-normal">Supported</th>
                  <th scope="col" class="py-2.5 pr-4 font-normal">Plausible</th>
                  <th scope="col" class="py-2.5 pr-4 font-normal">Wrong</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="k in BRIEFS" :key="k" class="border-b font-mono">
                  <td class="py-2 pr-4 font-sans capitalize">{{ k }}</td>
                  <td class="py-2 pr-4">{{ ev.adjudication[k].adjudicated }}</td>
                  <td class="py-2 pr-4">{{ ev.adjudication[k].supported.k }}</td>
                  <td class="py-2 pr-4">{{ ev.adjudication[k].plausible.k }}</td>
                  <td class="py-2 pr-4">{{ ev.adjudication[k].wrong.k }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="mt-3 max-w-3xl text-[15px] text-foreground/80">
            Numbers that didn’t re-run from a cited query were traced too: of
            {{ BRIEFS.reduce((a, k) => a + ev.ungrounded_numbers[k].adjudicated, 0) }} checked,
            {{ BRIEFS.reduce((a, k) => a + ev.ungrounded_numbers[k].derived.k, 0) }} were derived from cited results,
            {{ BRIEFS.reduce((a, k) => a + ev.ungrounded_numbers[k].uncited.k, 0) }} came from a query run but not cited, and
            {{ BRIEFS.reduce((a, k) => a + ev.ungrounded_numbers[k].unsupported.k, 0) }} were unsupported.
          </p>
        </div>
      </details>

      <details v-if="b" class="disclosure border-b py-2">
        <summary>The platform against doing it by hand</summary>
        <div class="max-w-3xl pb-6 pl-6 text-[15px]">
          <p class="text-foreground/80">
            Reproducing this month’s report through the Atlas’s own search, one taxon at a time, would take at least:
          </p>
          <p class="mt-3 flex flex-wrap gap-x-8 gap-y-2 font-mono">
            <span>{{ fmt(b.totals.queries) }} queries</span>
            <span>{{ fmt(b.totals.downloads) }} downloads</span>
            <span>{{ fmt(b.totals.joins) }} hand joins</span>
            <span>{{ fmt(b.totals.computations) }} calculations</span>
          </p>
          <p class="mt-3 text-foreground/80">
            The calculated pipeline takes {{ b.platform.calculated_arm_seconds }} s. Even scripted, the manual route’s requests at
            the Atlas’s polite rate take at least {{ b.totals.ala_request_floor_hours }} hours. A model, not a timing (model
            {{ b.model_version }}): it counts the fewest steps each insight needs, and nothing for mistakes.
          </p>
          <div class="mt-4 overflow-x-auto">
            <table class="w-full border-collapse text-sm">
              <thead>
                <tr class="border-b border-rule text-left text-[13px] text-muted-foreground">
                  <th scope="col" class="py-2.5 pr-4 font-normal">#</th><th scope="col" class="py-2.5 pr-4 font-normal">Step</th><th scope="col" class="py-2.5 pr-4 font-normal">Units</th><th scope="col" class="py-2.5 pr-4 font-normal">Per unit</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="s in b.steps" :key="s.step" class="border-b">
                  <td class="py-1.5 pr-4">{{ s.insight }}</td>
                  <td class="py-1.5 pr-4">{{ s.step }}</td>
                  <td class="py-1.5 pr-4 font-mono whitespace-nowrap">{{ fmt(s.units) }} {{ s.unit }}</td>
                  <td class="py-1.5 pr-4">{{ perUnit(s.perUnit) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </details>

      <details class="disclosure border-b py-2">
        <summary>The {{ totalRuns }} AI runs</summary>
        <div class="pb-6 pl-6">
          <p class="mb-3 text-sm text-muted-foreground">
            Scorer {{ ev.scorer_version }}, against calculated run <span class="font-mono">{{ ev.calculated_run_id.slice(0, 8) }}</span>.
            The runs themselves are not in the preview database.
          </p>
          <div class="overflow-x-auto">
            <table class="w-full max-w-3xl border-collapse text-sm">
              <thead>
                <tr class="border-b border-rule text-left text-[13px] text-muted-foreground">
                  <th scope="col" class="py-2.5 pr-4 font-normal">Brief</th><th scope="col" class="py-2.5 pr-4 font-normal">Run</th><th scope="col" class="py-2.5 pr-4 font-normal">Prompt</th><th scope="col" class="py-2.5 pr-4 font-normal">Turns</th><th scope="col" class="py-2.5 pr-4 font-normal">Cost</th>
                </tr>
              </thead>
              <tbody>
                <template v-for="k in BRIEFS" :key="k">
                  <tr v-for="r in ev.briefs[k].runs" :key="r.run_id" class="border-b font-mono">
                    <td class="py-1.5 pr-4 font-sans capitalize">{{ k }}</td>
                    <td class="py-1.5 pr-4">{{ r.run_id.slice(0, 8) }}</td>
                    <td class="py-1.5 pr-4">{{ r.prompt_version }}</td>
                    <td class="py-1.5 pr-4">{{ r.turns }}</td>
                    <td class="py-1.5 pr-4">${{ r.cost_usd.toFixed(2) }}</td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
        </div>
      </details>
    </div>
  </div>
</template>
