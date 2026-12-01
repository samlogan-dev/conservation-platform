<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { portalApi, type SpeciesGroup, type SpeciesQuery } from '@/apis/portal'
import { GROUP_LABELS, SPECIES_GROUPS, fmt, groupOf, taxonName } from '@/lib/insights'
import { useAsync } from '@/lib/useAsync'
import AsyncState from '@/components/AsyncState.vue'

/**
 * Every nationally threatened taxon in the corpus, findings or not. Filters live in the URL so a
 * filtered list can be bookmarked or shared, and the header search's "browse all" lands here.
 */
const route = useRoute()
const router = useRouter()

/** National status as ALA attaches it (EPBC categories); the API's own list replaces this once loaded. */
const FALLBACK_STATUSES = ['Extinct in the Wild', 'Critically Endangered', 'Endangered', 'Vulnerable', 'Conservation Dependent']
const SORTS = { name: 'Name', records: 'Most records', insights: 'Most findings' } as const
type Sort = keyof typeof SORTS
const PAGE = 50

const str = (v: unknown) => (typeof v === 'string' ? v : '')
const search = ref(str(route.query.q))
const debounced = ref(search.value)
const group = ref(str(route.query.group) as SpeciesGroup | '')
const status = ref(str(route.query.status))
const flagged = ref(route.query.flagged === 'true')
const sort = ref<Sort>((str(route.query.sort) as Sort) in SORTS ? (str(route.query.sort) as Sort) : 'name')
const page = ref(Math.max(0, Number(route.query.page ?? 1) - 1) || 0)

let timer: ReturnType<typeof setTimeout> | undefined
watch(search, (v) => {
  clearTimeout(timer)
  timer = setTimeout(() => (debounced.value = v.trim()), 250)
})
watch([debounced, group, status, flagged, sort], () => (page.value = 0))

// Keep the URL in step with the filters (replace, so Back leaves the page rather than undoing a filter).
watch([debounced, group, status, flagged, sort, page], () => {
  const query: Record<string, string> = {}
  if (debounced.value) query.q = debounced.value
  if (group.value) query.group = group.value
  if (status.value) query.status = status.value
  if (flagged.value) query.flagged = 'true'
  if (sort.value !== 'name') query.sort = sort.value
  if (page.value) query.page = String(page.value + 1)
  router.replace({ query })
})
// The header search can land here with a new ?q= while the page is open.
watch(
  () => route.query.q,
  (q) => {
    if (str(q) !== debounced.value) search.value = debounced.value = str(q)
  },
)

const filters = computed<SpeciesQuery>(() => ({
  q: debounced.value.length >= 2 ? debounced.value : undefined,
  group: group.value || undefined,
  status: status.value || undefined,
  flagged: flagged.value || undefined,
  sort: sort.value,
  limit: PAGE,
  offset: page.value * PAGE,
}))
const { data, loading, error } = useAsync(() => portalApi.species(filters.value), [filters])
const statuses = ref<string[]>(FALLBACK_STATUSES)
watch(data, (d) => {
  if (d?.statuses?.length) statuses.value = d.statuses.map((x) => x.status)
})
const pages = computed(() => Math.max(1, Math.ceil((data.value?.total ?? 0) / PAGE)))
const anyFilter = computed(() => !!(debounced.value || group.value || status.value || flagged.value))
function clear() {
  search.value = debounced.value = ''
  group.value = ''
  status.value = ''
  flagged.value = false
}
</script>

<template>
  <div>
    <h1 class="text-2xl font-semibold">Threatened species</h1>
    <p class="mt-1 max-w-3xl text-muted-foreground">
      Every nationally threatened taxon with an occurrence record in the corpus since 2015, whether or not this month’s
      report flags it. Open a species for its records, map and findings. Taxa with no record at all since 2015 never
      entered the corpus, so they are not listed here.
    </p>

    <div class="mt-6 flex flex-wrap items-center gap-2 text-sm">
      <label for="species-q" class="sr-only">Search by common or scientific name</label>
      <input
        id="species-q"
        v-model="search"
        type="search"
        placeholder="Common or scientific name"
        class="min-w-0 flex-1 rounded-md border bg-background px-3 py-1 sm:max-w-xs"
      />
      <label for="species-group" class="sr-only">Group</label>
      <select id="species-group" v-model="group" class="rounded-md border bg-background px-2 py-1">
        <option value="">All groups</option>
        <option v-for="g in SPECIES_GROUPS" :key="g" :value="g">{{ GROUP_LABELS[g] }}</option>
      </select>
      <label for="species-status" class="sr-only">National status</label>
      <select id="species-status" v-model="status" class="rounded-md border bg-background px-2 py-1">
        <option value="">Any status</option>
        <option v-for="s in statuses" :key="s" :value="s">{{ s }}</option>
      </select>
      <label class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 has-[:checked]:bg-muted">
        <input v-model="flagged" type="checkbox" class="accent-[var(--brand)]" />
        Has flags
      </label>
      <label for="species-sort" class="ml-auto text-muted-foreground">Sort</label>
      <select id="species-sort" v-model="sort" class="rounded-md border bg-background px-2 py-1">
        <option v-for="(text, key) in SORTS" :key="key" :value="key">{{ text }}</option>
      </select>
    </div>

    <AsyncState :loading="loading && !data" :error="error">
      <template v-if="data">
        <p class="mt-4 text-sm text-muted-foreground" aria-live="polite">
          {{ fmt(data.total) }} {{ data.total === 1 ? 'taxon' : 'taxa' }}
          <button v-if="anyFilter" type="button" class="ml-2 underline hover:text-foreground" @click="clear">Clear filters</button>
        </p>
        <div class="mt-2 overflow-x-auto" :class="loading && 'opacity-60'">
          <table class="w-full text-sm">
            <thead class="border-b text-left text-muted-foreground">
              <tr>
                <th class="px-2 py-2 font-medium">Species</th>
                <th class="hidden px-2 py-2 font-medium sm:table-cell">Group</th>
                <th class="px-2 py-2 font-medium">Status</th>
                <th class="px-2 py-2 text-right font-medium">Records since 2015</th>
                <th class="hidden px-2 py-2 text-right font-medium md:table-cell">Insights</th>
                <th class="px-2 py-2 text-right font-medium">Flags</th>
              </tr>
            </thead>
            <tbody class="divide-y">
              <tr v-for="t in data.items" :key="t.taxon_concept_id" class="hover:bg-muted/50">
                <td class="px-2 py-2">
                  <RouterLink :to="`/taxa/${encodeURIComponent(t.taxon_concept_id)}`" class="font-medium hover:underline">
                    {{ taxonName(t) }}
                  </RouterLink>
                  <span v-if="t.vernacular_name && t.scientific_name" class="block text-xs italic text-muted-foreground">{{ t.scientific_name }}</span>
                </td>
                <td class="hidden px-2 py-2 text-muted-foreground sm:table-cell">{{ GROUP_LABELS[groupOf(t) as SpeciesGroup] ?? '—' }}</td>
                <td class="px-2 py-2">{{ t.national_status ?? '—' }}</td>
                <td class="px-2 py-2 text-right tabular-nums">{{ fmt(t.records_since_2015) }}</td>
                <td class="hidden px-2 py-2 text-right tabular-nums md:table-cell">{{ t.insights ? fmt(t.insights) : '—' }}</td>
                <td class="px-2 py-2 text-right tabular-nums">
                  <span v-if="t.flags" class="inline-flex rounded-full bg-alert-soft px-2 py-0.5 text-xs font-medium text-alert">{{ fmt(t.flags) }}</span>
                  <span v-else class="text-muted-foreground">—</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="!data.items.length" class="py-6 text-sm text-muted-foreground">
          No threatened taxa match these filters.
        </p>
        <div v-if="data.total > PAGE" class="mt-4 flex items-center gap-3 text-sm">
          <button class="btn" :disabled="page === 0" @click="page--">Previous</button>
          <span>Page {{ page + 1 }} of {{ pages }}</span>
          <button class="btn" :disabled="page + 1 >= pages" @click="page++">Next</button>
        </div>
        <p class="mt-6 max-w-3xl text-xs text-muted-foreground">
          Insights counts every result for the taxon in this report, flagged or not: every taxon with enough records gets a
          range and a reporting-rate result. Flags counts those that carry a label: silent, evidence gap, regional silence,
          contraction, expansion, decline or increase. A flag is a signal to look at, not an assessment.
          <RouterLink to="/methods" class="underline">How each is calculated</RouterLink>.
        </p>
      </template>
    </AsyncState>
  </div>
</template>
