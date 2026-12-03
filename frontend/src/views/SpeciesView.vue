<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { portalApi, type SpeciesGroup, type SpeciesQuery } from '@/apis/portal'
import { GROUP_LABELS, SPECIES_GROUPS, fmt, groupOf, taxonName } from '@/lib/insights'
import { useAsync } from '@/lib/useAsync'
import AsyncState from '@/components/AsyncState.vue'
import PageHeader from '@/components/PageHeader.vue'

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
  <div class="pb-16">
    <PageHeader
      title="Threatened species"
      :meta="data ? `${fmt(data.total)} ${data.total === 1 ? 'taxon' : 'taxa'}${anyFilter ? ' match' : ' recorded since 2015'}` : undefined"
    />

    <div class="mt-6 flex flex-wrap items-end gap-3">
      <div class="flex min-w-0 flex-[1_1_18rem] flex-col gap-1.5">
        <label for="species-q" class="text-sm text-muted-foreground">Name</label>
        <input id="species-q" v-model="search" type="search" placeholder="Common or scientific name" class="field w-full" />
      </div>
      <div class="flex flex-col gap-1.5">
        <label for="species-group" class="text-sm text-muted-foreground">Group</label>
        <select id="species-group" v-model="group" class="field">
          <option value="">All groups</option>
          <option v-for="g in SPECIES_GROUPS" :key="g" :value="g">{{ GROUP_LABELS[g] }}</option>
        </select>
      </div>
      <div class="flex flex-col gap-1.5">
        <label for="species-status" class="text-sm text-muted-foreground">Status</label>
        <select id="species-status" v-model="status" class="field">
          <option value="">Any status</option>
          <option v-for="s in statuses" :key="s" :value="s">{{ s }}</option>
        </select>
      </div>
      <div class="flex flex-col gap-1.5">
        <label for="species-sort" class="text-sm text-muted-foreground">Sort</label>
        <select id="species-sort" v-model="sort" class="field">
          <option v-for="(text, key) in SORTS" :key="key" :value="key">{{ text }}</option>
        </select>
      </div>
      <label class="flex h-11 cursor-pointer items-center gap-2 text-[15px]">
        <input v-model="flagged" type="checkbox" class="size-4 accent-[var(--brand)]" />
        Flagged this month
      </label>
      <button v-if="anyFilter" type="button" class="link h-11 text-[15px]" @click="clear">Clear</button>
    </div>

    <AsyncState :loading="loading && !data" :error="error">
      <template v-if="data">
        <div class="mt-6 overflow-x-auto" :class="loading && 'opacity-60'" aria-live="polite">
          <table class="w-full border-collapse text-[15px]">
            <thead>
              <tr class="border-b border-rule text-left text-[13px] text-muted-foreground">
                <th scope="col" class="py-2.5 pr-4 font-normal">Species</th>
                <th scope="col" class="hidden py-2.5 pr-4 font-normal sm:table-cell">Group</th>
                <th scope="col" class="py-2.5 pr-4 font-normal">Status</th>
                <th scope="col" class="py-2.5 pr-4 text-right font-normal">Records since 2015</th>
                <th scope="col" class="py-2.5 text-right font-normal">Flags</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="t in data.items" :key="t.taxon_concept_id" class="border-b hover:bg-muted/50">
                <td class="py-3 pr-4">
                  <RouterLink
                    :to="`/taxa/${encodeURIComponent(t.taxon_concept_id)}`"
                    class="font-medium hover:underline"
                    :class="{ italic: !t.vernacular_name }"
                  >
                    {{ taxonName(t) }}
                  </RouterLink>
                  <i v-if="t.vernacular_name && t.scientific_name" class="ml-2 text-sm text-muted-foreground">{{ t.scientific_name }}</i>
                </td>
                <td class="hidden py-3 pr-4 text-muted-foreground sm:table-cell">{{ GROUP_LABELS[groupOf(t) as SpeciesGroup] ?? '—' }}</td>
                <td class="py-3 pr-4">{{ t.national_status ?? '—' }}</td>
                <td class="py-3 pr-4 text-right font-mono">{{ fmt(t.records_since_2015) }}</td>
                <td class="py-3 text-right font-mono" :class="t.flags ? 'text-alert' : 'text-muted-foreground'">{{ t.flags ? fmt(t.flags) : '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="!data.items.length" class="py-8 text-[15px] text-muted-foreground">No threatened taxa match these filters.</p>
        <div v-if="data.total > PAGE" class="mt-6 flex items-center gap-4 text-[15px]">
          <button class="btn-outline" :disabled="page === 0" @click="page--">Previous</button>
          <span class="font-mono text-sm text-muted-foreground">{{ page + 1 }} / {{ pages }}</span>
          <button class="btn-outline" :disabled="page + 1 >= pages" @click="page++">Next</button>
        </div>
        <details class="disclosure mt-8 max-w-3xl">
          <summary>What’s listed, and what a flag is</summary>
          <div class="space-y-2 pb-2 pl-6 text-[15px] text-foreground/80">
            <p>
              Every nationally threatened taxon with an occurrence record in the corpus since 2015, flagged or not. Taxa with
              no record at all since 2015 never entered the corpus, so they are not listed.
            </p>
            <p>
              Flags counts this month’s findings for the taxon that carry a label: silent, evidence gap, regional silence,
              contraction, expansion, decline or increase. A flag is a signal to look at, not an assessment.
              <RouterLink to="/methods" class="link">How each is calculated</RouterLink>
            </p>
          </div>
        </details>
      </template>
    </AsyncState>
  </div>
</template>
