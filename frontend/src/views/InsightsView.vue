<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import { insightsCsvUrl, portalApi, type InsightQuery, type InsightType } from '@/apis/portal'
import { GROUP_LABELS, INSIGHT_META, SPECIES_GROUPS, fmt, methodsHref } from '@/lib/insights'
import { useAsync } from '@/lib/useAsync'
import AsyncState from '@/components/AsyncState.vue'
import InsightRow from '@/components/InsightRow.vue'
import PageHeader from '@/components/PageHeader.vue'

const route = useRoute()
const type = computed(() => route.params.type as Exclude<InsightType, 'other'>)
const meta = computed(() => INSIGHT_META[type.value])

const label = ref<string>('')
const scope = ref<'' | 'national' | 'regional'>('')
const group = ref('')
const search = ref('')
const debounced = ref('')
const page = ref(0)
const PAGE = 50
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, (v) => {
  clearTimeout(timer)
  timer = setTimeout(() => (debounced.value = v), 250)
})
watch([type, label, scope, group, debounced], () => (page.value = 0))
watch(type, () => {
  label.value = Object.keys(meta.value.labels)[0] ?? ''
  scope.value = ''
}, { immediate: true })

const sort = computed(() => {
  if (type.value === 'range_change' && label.value === 'expansion') return 'aoo_change_desc'
  if (type.value === 'reporting_rate' && label.value === 'increase') return 'detection_ratio_desc'
  if (type.value === 'co_movement' && label.value === 'co_increase') return 'p_increase'
  if (type.value === 'silent_species' && label.value === 'regional_silence') return 'baseline_records'
  if (type.value === 'silent_species' && label.value === 'evidence_gap') return 'records_since_2015'
  return meta.value.defaultSort
})

/** The current filters, shared by the list and its CSV export. */
const filters = computed<InsightQuery>(() => ({
  type: type.value,
  label: label.value === '__unflagged' ? 'none' : label.value || undefined,
  region: scope.value || undefined,
  group: group.value || undefined,
  q: debounced.value || undefined,
  sort: sort.value,
}))
const csvUrl = computed(() => insightsCsvUrl(filters.value))

const { data, loading, error } = useAsync(
  () => portalApi.insights({ ...filters.value, limit: PAGE, offset: page.value * PAGE }),
  [type, label, scope, group, debounced, page],
)
const showScope = computed(() => ['reporting_rate', 'silent_species'].includes(type.value))
const showGroup = computed(() => type.value !== 'co_movement')
</script>

<template>
  <div class="pb-16">
    <PageHeader :title="meta.title" :crumbs="[{ to: '/', label: 'Report' }]" :meta="data ? `${fmt(data.total)} findings` : undefined">
      <p class="mt-3 max-w-3xl text-[17px] text-foreground/80">{{ meta.question }}</p>
      <template #actions>
        <RouterLink :to="methodsHref(type)" class="btn-outline">Method</RouterLink>
        <a :href="csvUrl" download class="btn-outline">CSV</a>
      </template>
    </PageHeader>

    <div v-if="Object.keys(meta.labels).length" role="group" aria-label="Flag" class="mt-6 flex flex-wrap gap-x-6 gap-y-2 border-b text-[15px]">
      <button
        v-for="(text, key) in meta.labels"
        :key="key"
        type="button"
        class="-mb-px border-b-2 pb-2.5"
        :class="label === key ? 'border-brand font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'"
        :aria-pressed="label === key"
        @click="label = String(key)"
      >
        {{ text }}
      </button>
      <button
        v-if="type === 'range_change' || type === 'reporting_rate' || type === 'co_movement'"
        type="button"
        class="-mb-px border-b-2 pb-2.5"
        :class="label === '__unflagged' ? 'border-brand font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'"
        :aria-pressed="label === '__unflagged'"
        @click="label = '__unflagged'"
      >
        Not flagged
      </button>
    </div>

    <div class="mt-5 flex flex-wrap items-end gap-3">
      <div class="flex min-w-0 flex-[1_1_16rem] flex-col gap-1.5">
        <label for="insights-q" class="text-sm text-muted-foreground">Species or bioregion</label>
        <input id="insights-q" v-model="search" type="search" placeholder="Filter by name" class="field w-full" />
      </div>
      <div v-if="showScope" class="flex flex-col gap-1.5">
        <label for="insights-scope" class="text-sm text-muted-foreground">Scale</label>
        <select id="insights-scope" v-model="scope" class="field">
          <option value="">National and regional</option>
          <option value="national">National</option>
          <option value="regional">By bioregion</option>
        </select>
      </div>
      <div v-if="showGroup" class="flex flex-col gap-1.5">
        <label for="insights-group" class="text-sm text-muted-foreground">Group</label>
        <select id="insights-group" v-model="group" class="field">
          <option value="">All groups</option>
          <option v-for="g in SPECIES_GROUPS" :key="g" :value="g">{{ GROUP_LABELS[g] }}</option>
        </select>
      </div>
    </div>

    <AsyncState :loading="loading && !data" :error="error">
      <template v-if="data">
        <ul class="mt-6 border-t border-rule" :class="loading && 'opacity-60'">
          <InsightRow v-for="i in data.items" :key="i.insight_id" :insight="i" />
        </ul>
        <p v-if="!data.items.length" class="py-8 text-[15px] text-muted-foreground">No findings match these filters.</p>
        <div v-if="data.total > PAGE" class="mt-6 flex items-center gap-4">
          <button class="btn-outline" :disabled="page === 0" @click="page--">Previous</button>
          <span class="font-mono text-sm text-muted-foreground">{{ page + 1 }} / {{ Math.ceil(data.total / PAGE) }}</span>
          <button class="btn-outline" :disabled="(page + 1) * PAGE >= data.total" @click="page++">Next</button>
        </div>
        <p v-if="data.total > 5000" class="mt-4 text-sm text-muted-foreground">The CSV holds the first 5,000.</p>
      </template>
    </AsyncState>
  </div>
</template>
