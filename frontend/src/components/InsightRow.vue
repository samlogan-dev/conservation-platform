<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { RouterLink } from 'vue-router'
import type { Insight, LoggedQuery } from '@/apis/portal'
import { portalApi } from '@/apis/portal'
import { INSIGHT_META, caveatOf, evidenceOf, headlineOf, isHeadline, labelOf, movedTaxaText, taxonName, toneOf } from '@/lib/insights'
import FigureTable from './FigureTable.vue'
import FeedbackButton from './FeedbackButton.vue'
import MethodsLink from './MethodsLink.vue'

/**
 * One finding as a ledger line: who or what it is about, the number it turns on, one sentence of
 * evidence, and its flag. The full figures, data confidence and supporting queries wait behind
 * "Details", for when the reader wants to check it.
 *
 * `lead` picks what the line starts with: the taxon or bioregion (lists of findings), or the kind
 * of signal (a species page, where the taxon is already the page).
 */
const props = withDefaults(defineProps<{ insight: Insight; lead?: 'subject' | 'signal'; showType?: boolean; /** On a bioregion's own page its name is noise. */ hideRegion?: boolean }>(), {
  lead: 'subject',
})
const open = ref(false)
const panel = useId()
const queries = ref<LoggedQuery[] | null>(null)

async function loadQueries() {
  if (queries.value || !props.insight.query_ids.length) return
  queries.value = (await portalApi.queries(props.insight.query_ids)).queries
}
function toggle() {
  open.value = !open.value
  if (open.value) loadQueries()
}

const i = computed(() => props.insight)
const meta = computed(() => (i.value.insight_type !== 'other' ? INSIGHT_META[i.value.insight_type] : null))
const label = computed(() => labelOf(i.value))
const tone = computed(() => toneOf(label.value))
const labelText = computed(() => {
  if (i.value.insight_type === 'notable_record' || i.value.insight_type === 'other') return null
  return label.value ? (meta.value?.labels[label.value] ?? label.value) : 'Not flagged'
})
const toneText = computed(() => (tone.value === 'alert' ? 'text-alert' : tone.value === 'good' ? 'text-good' : 'text-foreground'))

const subject = computed(() => {
  const x = i.value
  if (x.taxon_concept_id) return { name: taxonName(x), to: `/taxa/${encodeURIComponent(x.taxon_concept_id)}`, sciOnly: !x.vernacular_name }
  if (x.insight_type === 'co_movement' && x.region) return { name: x.region, to: `/regions/${encodeURIComponent(x.region)}`, sciOnly: false }
  return { name: x.figures.category ?? (isHeadline(x) ? 'Headline count' : 'Overview'), to: null, sciOnly: false }
})
/** The signal, worded for a species page: "Silent in NSW North Coast", "Recorded less often". */
const signal = computed(() => {
  const x = i.value
  if (x.insight_type === 'silent_species') {
    if (x.figures.kind === 'regional_silence') return `Silent in ${x.region}`
    if (x.figures.kind === 'evidence_gap') return 'Evidence gap'
    return 'Gone silent'
  }
  const base = {
    range_change: x.figures.flag === 'expansion' ? 'Range expanding' : x.figures.flag === 'contraction' ? 'Range contracting' : 'Range change',
    reporting_rate: x.figures.flag === 'increase' ? 'Recorded more often' : x.figures.flag === 'decline' ? 'Recorded less often' : 'Reporting rate',
    notable_record: 'Record out of place',
    co_movement: 'Bioregion co-movement',
  }[x.insight_type as string]
  return base ?? meta.value?.title ?? 'Finding'
})

const feedbackContext = computed(() => {
  const x = i.value
  const where = x.taxon_concept_id && x.region ? ` in ${x.region}` : ''
  return {
    insight_id: x.insight_id,
    taxon_concept_id: x.taxon_concept_id ?? undefined,
    region: x.region ?? undefined,
    subject: `${meta.value ? `${meta.value.title}: ` : ''}${subject.value.name}${where}`,
  }
})
</script>

<template>
  <li class="border-b py-5">
    <div class="flex flex-wrap items-baseline gap-x-6 gap-y-2">
      <div class="min-w-0 flex-[1_1_12rem]">
        <template v-if="lead === 'signal'">
          <p class="text-lg font-medium">{{ signal }}</p>
          <p v-if="insight.region && insight.figures.kind !== 'regional_silence'" class="text-sm text-muted-foreground">
            <RouterLink :to="`/regions/${encodeURIComponent(insight.region)}`" class="hover:underline">{{ insight.region }}</RouterLink>
          </p>
        </template>
        <template v-else>
          <RouterLink v-if="subject.to" :to="subject.to" class="text-[17px] font-medium hover:underline" :class="{ italic: subject.sciOnly }">
            {{ subject.name }}
          </RouterLink>
          <span v-else class="text-[17px] font-medium">{{ subject.name }}</span>
          <p class="text-sm text-muted-foreground">
            <i v-if="insight.vernacular_name && insight.scientific_name">{{ insight.scientific_name }}</i>
            <template v-if="insight.region && insight.insight_type !== 'co_movement' && !hideRegion">
              <span v-if="insight.vernacular_name" aria-hidden="true"> · </span>
              <RouterLink :to="`/regions/${encodeURIComponent(insight.region)}`" class="hover:underline">{{ insight.region }}</RouterLink>
            </template>
            <template v-if="showType && meta"><span aria-hidden="true"> · </span>{{ meta.title }}</template>
          </p>
        </template>
      </div>

      <p class="shrink-0 text-right font-mono text-2xl leading-none whitespace-nowrap sm:w-32" :class="toneText">{{ headlineOf(insight) }}</p>

      <div class="min-w-0 flex-[2_1_20rem] text-[15px]">
        <p>{{ evidenceOf(insight) }}</p>
        <p v-if="caveatOf(insight)" class="mt-1 text-sm text-alert">{{ caveatOf(insight) }}</p>
      </div>

      <div class="flex shrink-0 items-center gap-x-5">
        <span v-if="labelText" class="w-28 text-sm" :class="label ? toneText : 'text-muted-foreground'">{{ labelText }}</span>
        <button
          type="button"
          class="text-sm text-brand hover:text-foreground hover:underline"
          :aria-expanded="open"
          :aria-controls="panel"
          @click="toggle"
        >
          {{ open ? 'Hide details' : 'Details' }}
        </button>
        <FeedbackButton :context="feedbackContext" />
      </div>
    </div>

    <div v-if="open" :id="panel" class="mt-4 space-y-4 border bg-card p-4 sm:p-5">
      <p class="max-w-3xl text-[15px]">{{ insight.summary }}</p>
      <p v-if="insight.insight_type === 'co_movement' && movedTaxaText(insight)" class="text-sm text-muted-foreground">
        Taxa: {{ movedTaxaText(insight) }}
      </p>
      <div class="grid gap-6 md:grid-cols-2">
        <div>
          <h4 class="mb-2 text-sm font-semibold">Figures</h4>
          <FigureTable :data="insight.figures" :hide="['declining_taxa', 'increasing_taxa', 'category']" />
        </div>
        <div>
          <h4 class="mb-2 text-sm font-semibold">Data confidence</h4>
          <FigureTable :data="insight.confidence" />
        </div>
      </div>
      <p class="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-muted-foreground">
        <span>Period {{ insight.period_start }} to {{ insight.period_end }}</span>
        <MethodsLink :type="insight.insight_type" />
      </p>
      <div v-if="insight.query_ids.length">
        <h4 class="mb-1 text-sm font-semibold">Supporting queries (as the AI ran them)</h4>
        <p v-if="!queries" class="text-sm text-muted-foreground">Loading…</p>
        <details v-for="q in queries ?? []" :key="q.query_id" class="mb-1 text-sm">
          <summary class="cursor-pointer">
            Query {{ q.query_id }}: {{ q.row_count }} rows{{ q.truncated ? ' (capped)' : '' }}, {{ q.duration_ms }} ms
          </summary>
          <pre class="mt-1 overflow-x-auto bg-muted p-2 font-mono text-xs whitespace-pre-wrap">{{ q.sql }}</pre>
        </details>
      </div>
    </div>
  </li>
</template>
