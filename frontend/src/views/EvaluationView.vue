<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { portalApi } from '@/apis/portal'
import { fmt } from '@/lib/insights'
import { useAsync } from '@/lib/useAsync'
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
  <div>
    <RouterLink to="/methods#evaluation" class="text-sm text-muted-foreground hover:underline">← Methods</RouterLink>
    <p class="mt-2 text-sm font-medium text-brand">Honours research</p>
    <h1 class="mt-1 text-2xl font-semibold">How this was evaluated</h1>
    <div class="mt-2 max-w-3xl space-y-2 text-muted-foreground">
      <p>
        The platform began as a UTS Honours project asking whether an AI analyst could do this reporting. An AI analyst
        (Claude) with read-only SQL access to the same database was compared with the calculated pipeline, which is the
        reference here, not the truth. Each brief was run {{ ev.briefs.guided.runs.length }} times ({{ totalRuns }} runs in all)
        and scored automatically; a sample of findings and numbers was then checked by hand.
      </p>
      <ul class="list-disc space-y-0.5 pl-5 text-sm">
        <li v-for="k in BRIEFS" :key="k"><strong class="text-foreground capitalize">{{ k }}</strong> brief: {{ BRIEF_TEXT[k] }}.</li>
      </ul>
      <p class="text-sm">
        The report you see uses the calculated pipeline only. The AI arm is not part of the preview.
      </p>
    </div>

    <section class="mt-8">
      <h2 class="text-lg font-semibold">Results by brief</h2>
      <div class="mt-2 overflow-x-auto">
        <table class="w-full min-w-[40rem] text-sm">
          <thead class="border-b text-left text-muted-foreground">
            <tr>
              <th class="px-2 py-2 font-medium">Measure</th>
              <th v-for="k in BRIEFS" :key="k" class="px-2 py-2 font-medium capitalize">{{ k }}</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            <tr v-for="r in rows" :key="r.label" class="align-top">
              <td class="max-w-64 px-2 py-2">
                <div class="font-medium">{{ r.label }}</div>
                <div class="text-xs text-muted-foreground">{{ r.note }}</div>
              </td>
              <td v-for="(c, i) in r.cells" :key="i" class="px-2 py-2">
                <div class="text-base font-semibold tabular-nums">{{ c.v }}</div>
                <div class="text-xs text-muted-foreground">{{ c.d }}</div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="mt-2 text-xs text-muted-foreground">
        The open brief was not asked to reproduce the five insights, so reproduction and flag agreement do not apply to it.
      </p>
    </section>

    <section class="mt-10 grid gap-8 lg:grid-cols-2">
      <div>
        <h2 class="text-lg font-semibold">Discovery by kind of finding</h2>
        <p class="text-sm text-muted-foreground">Share of the calculated arm’s top findings of each kind that the AI surfaced, pooled over runs.</p>
        <div class="mt-2 overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="border-b text-left text-muted-foreground">
              <tr>
                <th class="px-2 py-1.5 font-medium">Finding</th>
                <th v-for="k in BRIEFS" :key="k" class="px-2 py-1.5 font-medium capitalize">{{ k }}</th>
              </tr>
            </thead>
            <tbody class="divide-y">
              <tr v-for="(text, set) in FINDING_SETS" :key="set">
                <td class="px-2 py-1.5">{{ text }}</td>
                <td v-for="k in BRIEFS" :key="k" class="px-2 py-1.5 tabular-nums" :title="shareDetail(ev.briefs[k].discovery_by_set[set]?.by_key)">
                  {{ share(ev.briefs[k].discovery_by_set[set]?.by_key) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <ul class="mt-3 space-y-0.5 text-sm">
          <li v-for="d in diffs" :key="d.key">
            Discovery, {{ d.text.toLowerCase() }}: <strong>+{{ Math.round((ev.discovery_recall_differences[d.key]?.diff ?? 0) * 100) }} percentage points</strong>
            <span class="text-muted-foreground">(95% CI {{ ci(ev.discovery_recall_differences[d.key]?.ci95) }})</span>
          </li>
        </ul>
      </div>

      <div>
        <h2 class="text-lg font-semibold">Checked by hand</h2>
        <p class="text-sm text-muted-foreground">
          Findings beyond the calculated arm, adjudicated against the records: supported, plausible but not shown, or wrong.
        </p>
        <div class="mt-2 overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="border-b text-left text-muted-foreground">
              <tr>
                <th class="px-2 py-1.5 font-medium">Brief</th>
                <th class="px-2 py-1.5 font-medium">Checked</th>
                <th class="px-2 py-1.5 font-medium">Supported</th>
                <th class="px-2 py-1.5 font-medium">Plausible</th>
                <th class="px-2 py-1.5 font-medium">Wrong</th>
              </tr>
            </thead>
            <tbody class="divide-y">
              <tr v-for="k in BRIEFS" :key="k">
                <td class="px-2 py-1.5 capitalize">{{ k }}</td>
                <td class="px-2 py-1.5 tabular-nums">{{ ev.adjudication[k].adjudicated }}</td>
                <td class="px-2 py-1.5 tabular-nums">{{ ev.adjudication[k].supported.k }}</td>
                <td class="px-2 py-1.5 tabular-nums">{{ ev.adjudication[k].plausible.k }}</td>
                <td class="px-2 py-1.5 tabular-nums">{{ ev.adjudication[k].wrong.k }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="mt-3 text-sm text-muted-foreground">
          Numbers that did not re-run from a cited query were traced too: of
          {{ BRIEFS.reduce((a, k) => a + ev.ungrounded_numbers[k].adjudicated, 0) }} checked,
          {{ BRIEFS.reduce((a, k) => a + ev.ungrounded_numbers[k].derived.k, 0) }} were derived from cited results,
          {{ BRIEFS.reduce((a, k) => a + ev.ungrounded_numbers[k].uncited.k, 0) }} came from a query the AI ran but did not cite, and
          {{ BRIEFS.reduce((a, k) => a + ev.ungrounded_numbers[k].unsupported.k, 0) }} were unsupported.
        </p>
      </div>
    </section>

    <section class="mt-10 max-w-3xl">
      <h2 class="text-lg font-semibold">What it means for the platform</h2>
      <ul class="mt-2 list-disc space-y-1 pl-5 text-sm">
        <li>
          Given the definitions, the AI reproduced the calculated figures almost exactly
          ({{ mean(ev.briefs.guided.reproduction?.figure_agreement, 1) }} of figures). Left to choose its own method, agreement
          fell to {{ mean(ev.briefs.named.reproduction?.figure_agreement) }}: the definitions, not the analyst, carry the result.
        </li>
        <li>
          Without the five insights to aim at, it surfaced about {{ mean(ev.briefs.open.discovery_recall_by_key) }} of the
          calculated arm’s top findings, and different runs reported different taxa. What it did report was well grounded
          and, where checked, mostly supported.
        </li>
        <li>
          So the report is built on fixed, versioned definitions, with every threshold on the
          <RouterLink to="/methods" class="underline">Methods</RouterLink> page. An “ask a question” feature built on the AI
          arm may come later, depending on feedback.
        </li>
      </ul>
    </section>

    <section v-if="b" class="mt-10">
      <h2 class="text-lg font-semibold">The platform against the manual route</h2>
      <p class="mt-1 max-w-3xl text-sm text-muted-foreground">
        What reproducing this month’s report by hand would take: ALA’s own search and downloads, one taxon at a time.
        A model, not a timing: each step counts the fewest queries, downloads, hand joins and calculations it needs, from
        the corpus’s own counts, and nothing for mistakes or for learning the method (model {{ b.model_version }}).
      </p>
      <div class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div class="rounded-lg border p-3"><div class="text-2xl font-semibold">{{ fmt(b.totals.queries) }}</div><div class="text-xs text-muted-foreground">ALA queries</div></div>
        <div class="rounded-lg border p-3"><div class="text-2xl font-semibold">{{ fmt(b.totals.downloads) }}</div><div class="text-xs text-muted-foreground">record downloads</div></div>
        <div class="rounded-lg border p-3"><div class="text-2xl font-semibold">{{ fmt(b.totals.joins) }}</div><div class="text-xs text-muted-foreground">hand joins</div></div>
        <div class="rounded-lg border p-3"><div class="text-2xl font-semibold">{{ fmt(b.totals.computations) }}</div><div class="text-xs text-muted-foreground">calculations</div></div>
      </div>
      <p class="mt-2 text-sm">
        The platform: <strong>no manual steps</strong>; the calculated pipeline takes {{ b.platform.calculated_arm_seconds }} s.
        Even scripted, the manual route’s requests at ALA’s polite rate take at least {{ b.totals.ala_request_floor_hours }} hours.
      </p>
      <details class="mt-2 text-sm">
        <summary class="cursor-pointer text-muted-foreground">Steps and assumptions</summary>
        <div class="overflow-x-auto">
          <table class="mt-2 w-full text-xs">
            <thead class="border-b text-left text-muted-foreground">
              <tr><th class="px-2 py-1 font-medium">#</th><th class="px-2 py-1 font-medium">Step</th><th class="px-2 py-1 font-medium">Units</th><th class="px-2 py-1 font-medium">Per unit</th></tr>
            </thead>
            <tbody class="divide-y">
              <tr v-for="s in b.steps" :key="s.step">
                <td class="px-2 py-1">{{ s.insight }}</td>
                <td class="px-2 py-1">{{ s.step }}</td>
                <td class="px-2 py-1 whitespace-nowrap">{{ fmt(s.units) }} {{ s.unit }}</td>
                <td class="px-2 py-1">{{ perUnit(s.perUnit) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>
    </section>

    <details class="mt-10 text-sm">
      <summary class="cursor-pointer text-muted-foreground">The {{ totalRuns }} AI runs</summary>
      <p class="mt-2 text-xs text-muted-foreground">
        Scorer {{ ev.scorer_version }}, against calculated run <span class="font-mono">{{ ev.calculated_run_id.slice(0, 8) }}</span>,
        summarised {{ created }}. The runs themselves are not in the preview database.
      </p>
      <div class="mt-2 overflow-x-auto">
        <table class="w-full text-xs">
          <thead class="border-b text-left text-muted-foreground">
            <tr>
              <th class="px-2 py-1 font-medium">Brief</th>
              <th class="px-2 py-1 font-medium">Run</th>
              <th class="px-2 py-1 font-medium">Prompt</th>
              <th class="px-2 py-1 font-medium">Turns</th>
              <th class="px-2 py-1 font-medium">Cost</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            <template v-for="k in BRIEFS" :key="k">
              <tr v-for="r in ev.briefs[k].runs" :key="r.run_id">
                <td class="px-2 py-1 capitalize">{{ k }}</td>
                <td class="px-2 py-1 font-mono">{{ r.run_id.slice(0, 8) }}</td>
                <td class="px-2 py-1 font-mono">{{ r.prompt_version }}</td>
                <td class="px-2 py-1">{{ r.turns }}</td>
                <td class="px-2 py-1">${{ r.cost_usd.toFixed(2) }}</td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </details>
  </div>
</template>
