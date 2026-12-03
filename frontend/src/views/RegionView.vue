<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { insightsCsvUrl, portalApi, type Insight } from '@/apis/portal'
import { evidenceOf, fmt, headlineOf, labelOf, taxonName } from '@/lib/insights'
import { useAsync } from '@/lib/useAsync'
import AsyncState from '@/components/AsyncState.vue'
import InsightRow from '@/components/InsightRow.vue'
import LedgerRow from '@/components/LedgerRow.vue'
import RegionMap from '@/components/RegionMap.vue'
import FeedbackButton from '@/components/FeedbackButton.vue'
import MethodsLink from '@/components/MethodsLink.vue'
import PageHeader from '@/components/PageHeader.vue'

/**
 * A bioregion: whether its threatened species moved together, then a ledger of what this month's
 * report flags here (gone quiet, recorded less or more often, records out of place). Each line
 * opens to its findings; each finding opens to its figures.
 */
const route = useRoute()
const region = computed(() => String(route.params.region))
const { data, loading, error } = useAsync(
  () => portalApi.insights({ region: region.value, limit: 500, sort: 'name' }),
  [region],
)
const csvUrl = computed(() => insightsCsvUrl({ region: region.value, sort: 'name' }))
const coMovement = computed(() => data.value?.items.find((i) => i.insight_type === 'co_movement'))

/** One plain sentence on co-movement here, with its test result. */
const coText = computed(() => {
  const c = coMovement.value
  if (!c) return null
  const f = c.figures
  if (f.flag === 'co_decline' || f.flag === 'co_increase') {
    const up = f.flag === 'co_increase'
    const q = up ? f.q_increase : f.q_decline
    const p = up ? f.p_increase : f.p_decline
    return {
      strong: `${up ? f.increases : f.declines} of ${f.taxa_assessed} threatened taxa assessed here were recorded ${up ? 'more' : 'less'} often`,
      rest: `more than the national rate predicts (p ${Number(p).toPrecision(2)}, q ${Number(q).toFixed(2)}).${q >= 0.05 ? ' After allowing for testing every bioregion, this could be chance.' : ''}`,
      tone: up ? 'text-good' : 'text-alert',
    }
  }
  return {
    strong: `${f.declines} recorded less often and ${f.increases} more often, of ${f.taxa_assessed} taxa assessed`,
    rest: 'no more than the national rate predicts.',
    tone: 'text-foreground',
  }
})

type Row = { id: string; title: string; tone: 'alert' | 'good' | 'ink'; items: Insight[] }
const rows = computed<Row[]>(() => {
  const items = data.value?.items ?? []
  const by = (pred: (i: Insight) => boolean) => items.filter(pred)
  return [
    { id: 'quiet', title: 'Gone quiet here', tone: 'alert' as const, items: by((i) => i.insight_type === 'silent_species' && labelOf(i) === 'regional_silence') },
    { id: 'less', title: 'Recorded less often', tone: 'alert' as const, items: by((i) => i.insight_type === 'reporting_rate' && i.figures.flag === 'decline') },
    { id: 'more', title: 'Recorded more often', tone: 'good' as const, items: by((i) => i.insight_type === 'reporting_rate' && i.figures.flag === 'increase') },
    { id: 'notable', title: 'Records out of place', tone: 'ink' as const, items: by((i) => i.insight_type === 'notable_record') },
    {
      id: 'other',
      title: 'Other findings',
      tone: 'ink' as const,
      items: by((i) => i.insight_type === 'silent_species' && labelOf(i) !== 'regional_silence'),
    },
  ].filter((r) => r.items.length)
})
const top = (items: Insight[]) =>
  items.slice(0, 3).map((i) => ({ name: taxonName(i), sciOnly: !i.vernacular_name, value: headlineOf(i) }))
/** Reporting-rate rows that were assessed but not flagged: context, behind a disclosure. */
const unflaggedRates = computed(() => (data.value?.items ?? []).filter((i) => i.insight_type === 'reporting_rate' && !i.figures.flag))

const open = ref<string | null>(null)
</script>

<template>
  <div class="pb-16">
    <PageHeader
      :title="region"
      :crumbs="[{ to: '/regions', label: 'Bioregions' }]"
      :meta="data ? `IBRA 7 bioregion  /  ${fmt(rows.reduce((a, r) => a + r.items.length, 0))} findings this month` : 'IBRA 7 bioregion'"
    >
      <template #actions>
        <FeedbackButton :context="{ region, subject: `${region} bioregion` }" label="Something wrong?" variant="outline" />
        <a :href="csvUrl" download class="btn-outline">CSV</a>
      </template>
    </PageHeader>

    <AsyncState :loading="loading" :error="error">
      <div class="flex flex-wrap items-center gap-x-10 gap-y-4 pt-8">
        <div class="min-w-0 flex-[999_1_28rem]">
          <p v-if="coText" class="max-w-3xl text-[17px] leading-relaxed">
            <strong class="font-medium" :class="coText.tone">{{ coText.strong }}</strong>, {{ coText.rest }}
            <MethodsLink type="co_movement" label="Method" class="ml-1" />
          </p>
          <p v-else class="text-[15px] text-muted-foreground">Too few threatened taxa with enough records here to test for co-movement.</p>
        </div>
        <div class="w-44 shrink-0">
          <RegionMap :values="{ [region]: 1 }" :max="1" :outlined="[region]" :height="150" :tooltip="(n) => n" />
        </div>
      </div>

      <section aria-labelledby="region-ledger" class="pt-8">
        <h2 id="region-ledger" class="border-b border-rule pb-3 text-[22px] font-semibold">This month</h2>
        <p v-if="!rows.length" class="py-6 text-[15px] text-muted-foreground">No regional findings for this bioregion.</p>
        <LedgerRow
          v-for="row in rows"
          :key="row.id"
          :title="row.title"
          :count="fmt(row.items.length)"
          :tone="row.tone"
          :top="top(row.items)"
          :open="open === row.id"
          @toggle="open = open === row.id ? null : row.id"
        >
          <ul class="border-t">
            <InsightRow v-for="i in row.items" :key="i.insight_id" :insight="i" hide-region />
          </ul>
        </LedgerRow>
        <details v-if="unflaggedRates.length" class="disclosure mt-2">
          <summary>{{ unflaggedRates.length }} more taxa assessed here, not flagged</summary>
          <ul class="border-t">
            <li v-for="i in unflaggedRates" :key="i.insight_id" class="flex flex-wrap gap-x-6 border-b py-2.5 pl-6 text-[15px]">
              <span class="min-w-0 flex-[1_1_14rem]">{{ taxonName(i) }}</span>
              <span class="w-20 text-right font-mono">{{ headlineOf(i) }}</span>
              <span class="min-w-0 flex-[2_1_18rem] text-muted-foreground">{{ evidenceOf(i) }}</span>
            </li>
          </ul>
        </details>
      </section>
    </AsyncState>
  </div>
</template>
