<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { insightsCsvUrl, portalApi, type Region } from '@/apis/portal'
import { useAsync } from '@/lib/useAsync'
import AsyncState from '@/components/AsyncState.vue'
import LabelBadge from '@/components/LabelBadge.vue'
import { MIN_TAXA_FOR_BALANCE, regionBalance } from '@/lib/insights'
import RegionMap from '@/components/RegionMap.vue'
import MethodsLink from '@/components/MethodsLink.vue'
import CsvLink from '@/components/CsvLink.vue'
import PageHeader from '@/components/PageHeader.vue'

const { data, loading, error } = useAsync(() => portalApi.regions())
const sortKey = ref<'region' | 'declines' | 'increases' | 'silences' | 'notable'>('declines')

const value = (r: Region, k: string) =>
  k === 'region' ? r.region : k === 'declines' ? (r.co_movement?.declines ?? -1) : k === 'increases' ? (r.co_movement?.increases ?? -1) : (r as any)[k]
const rows = computed(() =>
  [...(data.value?.regions ?? [])].sort((a, b) =>
    sortKey.value === 'region' ? a.region.localeCompare(b.region) : value(b, sortKey.value) - value(a, sortKey.value),
  ),
)
/** What the map shades: one measure per bioregion. */
const MEASURES = {
  balance: { label: 'More or less often recorded', mode: 'diverging', tone: 'brand', legend: ['more declines', 'more increases'] },
  silences: { label: 'Gone quiet', mode: 'sequential', tone: 'alert', legend: ['none', 'most'] },
  notable: { label: 'Notable records', mode: 'sequential', tone: 'brand', legend: ['none', 'most'] },
} as const
const measure = ref<keyof typeof MEASURES>('balance')
const balance = computed(() => regionBalance(data.value?.regions ?? []))
const mapValues = computed(() =>
  Object.fromEntries(
    (data.value?.regions ?? []).map((r) => [
      r.region,
      measure.value === 'balance' ? (balance.value[r.region] ?? null) : r[measure.value],
    ]),
  ),
)
const flagged = computed(() => (data.value?.regions ?? []).filter((r) => r.co_movement?.flag).map((r) => r.region))
function tip(name: string) {
  const r = data.value?.regions.find((x) => x.region === name)
  if (!r) return `${name}: no regional findings`
  if (measure.value === 'balance') {
    const cm = r.co_movement
    return cm
      ? `${name}: ${cm.declines} declined, ${cm.increases} increased of ${cm.taxa_assessed} taxa${cm.flag ? ` — ${cm.flag === 'co_decline' ? 'co-decline' : 'co-increase'}` : ''}`
      : `${name}: no taxa assessed`
  }
  return `${name}: ${r[measure.value]} ${measure.value === 'silences' ? 'taxa gone quiet' : 'notable records'}`
}

const coMovementCsv = insightsCsvUrl({ type: 'co_movement', sort: 'p_decline' })

const columns = [
  { key: 'region', label: 'Bioregion' },
  { key: 'declines', label: 'Recorded less often' },
  { key: 'increases', label: 'Recorded more often' },
  { key: 'silences', label: 'Gone quiet' },
  { key: 'notable', label: 'Notable records' },
] as const
</script>

<template>
  <div class="pb-16">
    <PageHeader
      title="Bioregions"
      :meta="data ? `${data.regions.length} IBRA bioregions  /  ${flagged.length} where species moved together` : undefined"
    >
      <template #actions>
        <CsvLink :href="coMovementCsv" label="Co-movement CSV" />
      </template>
    </PageHeader>

    <AsyncState :loading="loading" :error="error">
      <section class="pt-8">
        <div role="group" aria-label="What the map shows" class="mb-4 flex flex-wrap gap-x-6 gap-y-2 border-b text-[15px]">
          <button
            v-for="(m, k) in MEASURES"
            :key="k"
            type="button"
            class="-mb-px border-b-2 pb-2.5"
            :class="measure === k ? 'border-brand font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'"
            :aria-pressed="measure === k"
            @click="measure = k"
          >
            {{ m.label }}
          </button>
        </div>
        <div class="max-w-3xl">
          <RegionMap
            :values="mapValues"
            :mode="MEASURES[measure].mode"
            :tone="MEASURES[measure].tone"
            :legend="[...MEASURES[measure].legend]"
            :outlined="measure === 'balance' ? flagged : []"
            :tooltip="tip"
          />
          <p class="mt-1 text-sm text-muted-foreground">
            <template v-if="measure === 'balance'">
              Threatened taxa recorded more often minus those recorded less often, as a share of those assessed. Outlined:
              more moved together than chance predicts. Blank: under {{ MIN_TAXA_FOR_BALANCE }} taxa.
            </template>
            <template v-else-if="measure === 'silences'">Taxon–bioregion pairs gone quiet while still recorded elsewhere.</template>
            <template v-else>Records this month far outside a taxon’s known range or new to the bioregion.</template>
            Click a bioregion to open it.
          </p>
        </div>
      </section>

      <section class="pt-10">
        <div class="overflow-x-auto">
          <table class="w-full min-w-[40rem] border-collapse text-[15px]">
            <thead>
              <tr class="border-b border-rule text-left text-[13px] text-muted-foreground">
                <th v-for="c in columns" :key="c.key" scope="col" class="py-2.5 pr-4 font-normal" :class="c.key !== 'region' && 'text-right'">
                  <button
                    type="button"
                    class="hover:text-foreground"
                    :class="sortKey === c.key && 'font-medium text-foreground underline underline-offset-4'"
                    :aria-pressed="sortKey === c.key"
                    @click="sortKey = c.key"
                  >
                    {{ c.label }}
                  </button>
                </th>
                <th scope="col" class="py-2.5 font-normal">Moved together</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in rows" :key="r.region" class="border-b hover:bg-muted/50">
                <td class="py-3 pr-4">
                  <RouterLink :to="`/regions/${encodeURIComponent(r.region)}`" class="font-medium hover:underline">{{ r.region }}</RouterLink>
                </td>
                <td class="py-3 pr-4 text-right font-mono">{{ r.co_movement ? `${r.co_movement.declines} of ${r.co_movement.taxa_assessed}` : '—' }}</td>
                <td class="py-3 pr-4 text-right font-mono">{{ r.co_movement ? `${r.co_movement.increases} of ${r.co_movement.taxa_assessed}` : '—' }}</td>
                <td class="py-3 pr-4 text-right font-mono">{{ r.silences || '—' }}</td>
                <td class="py-3 pr-4 text-right font-mono">{{ r.notable || '—' }}</td>
                <td class="py-3">
                  <LabelBadge v-if="r.co_movement?.flag" :label="r.co_movement.flag" :text="r.co_movement.flag === 'co_decline' ? 'Co-decline' : 'Co-increase'" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <details class="disclosure mt-6 max-w-3xl">
          <summary>What the columns mean</summary>
          <div class="space-y-2 pb-2 pl-6 text-[15px] text-foreground/80">
            <p>
              Bioregions are IBRA 7, the place-based unit of the Threatened Species Action Plan. Recorded less and more often
              count threatened taxa whose reporting rate moved 30% or more there. Moved together marks more movement in one
              direction than the national rate predicts: a screening test, not proof.
            </p>
            <p>About 15% of threatened records are offshore and fall in no bioregion.</p>
            <p class="flex flex-wrap gap-x-6 gap-y-1">
              <MethodsLink type="reporting_rate" label="Reporting-rate method" />
              <MethodsLink type="co_movement" label="Co-movement method" />
            </p>
          </div>
        </details>
      </section>
    </AsyncState>
  </div>
</template>
