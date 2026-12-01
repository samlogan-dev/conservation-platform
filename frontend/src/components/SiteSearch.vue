<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { Search } from 'lucide-vue-next'
import { portalApi, type SearchResult } from '@/apis/portal'
import { fmt, taxonName } from '@/lib/insights'

/**
 * Species and bioregion search: a combobox over /search. Arrow keys move through the results,
 * Enter opens the highlighted one (or the first), Escape closes the list.
 */
const props = withDefaults(defineProps<{ size?: 'compact' | 'large'; placeholder?: string }>(), {
  size: 'compact',
  placeholder: 'Search species or bioregion',
})

const router = useRouter()
const id = useId()
const listId = `${id}-list`
const input = ref<HTMLInputElement | null>(null)
const query = ref('')
const open = ref(false)
const loading = ref(false)
const failed = ref(false)
const results = ref<SearchResult | null>(null)
const active = ref(-1)

type Option = { key: string; to: string; kind: 'taxon' | 'region'; primary: string; secondary: string | null; meta: string }
const options = computed<Option[]>(() => {
  const r = results.value
  if (!r) return []
  return [
    ...r.taxa.map((t) => ({
      key: `t:${t.taxon_concept_id}`,
      to: `/taxa/${encodeURIComponent(t.taxon_concept_id)}`,
      kind: 'taxon' as const,
      primary: taxonName(t),
      secondary: t.vernacular_name ? t.scientific_name : null,
      meta: [t.national_status, t.insights ? `${fmt(t.insights)} insight${t.insights === 1 ? '' : 's'}` : 'no insights this month'].filter(Boolean).join(' · '),
    })),
    ...r.regions.map((g) => ({
      key: `r:${g.region}`,
      to: `/regions/${encodeURIComponent(g.region)}`,
      kind: 'region' as const,
      primary: g.region,
      secondary: null,
      meta: `Bioregion · ${fmt(g.insights)} insight${g.insights === 1 ? '' : 's'}`,
    })),
  ]
})
const taxaCount = computed(() => results.value?.taxa.length ?? 0)
const trimmed = computed(() => query.value.trim())

let timer: ReturnType<typeof setTimeout> | undefined
let controller: AbortController | null = null
watch(query, () => {
  clearTimeout(timer)
  active.value = -1
  if (trimmed.value.length < 2) {
    controller?.abort()
    results.value = null
    loading.value = false
    failed.value = false
    return
  }
  open.value = true
  loading.value = true
  timer = setTimeout(run, 200)
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  controller?.abort()
})

async function run() {
  controller?.abort()
  controller = new AbortController()
  const mine = controller
  try {
    const r = await portalApi.search(trimmed.value, mine.signal)
    if (mine !== controller) return
    results.value = r
    failed.value = false
  } catch (e: any) {
    if (mine !== controller || e?.code === 'ERR_CANCELED') return
    results.value = null
    failed.value = true
  } finally {
    if (mine === controller) loading.value = false
  }
}

function go(option: Option | undefined) {
  if (!option) return
  router.push(option.to)
  query.value = ''
  open.value = false
  input.value?.blur()
}

function onKey(e: KeyboardEvent) {
  const n = options.value.length
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    open.value = true
    if (n) active.value = (active.value + 1) % n
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    if (n) active.value = active.value <= 0 ? n - 1 : active.value - 1
  } else if (e.key === 'Enter') {
    if (!open.value || !n) return
    e.preventDefault()
    go(options.value[active.value >= 0 ? active.value : 0])
  } else if (e.key === 'Escape') {
    if (open.value && trimmed.value) {
      e.preventDefault()
      open.value = false
    } else {
      query.value = ''
    }
  }
}

const showList = computed(() => open.value && trimmed.value.length >= 2)
const optionId = (i: number) => `${id}-opt-${i}`
const browseTo = computed(() => ({ path: '/species', query: trimmed.value ? { q: trimmed.value } : {} }))
</script>

<template>
  <div class="relative w-full" :class="props.size === 'large' ? 'max-w-2xl' : ''">
    <label :for="`${id}-input`" class="sr-only">Search threatened species or bioregions</label>
    <Search
      class="pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground"
      :class="props.size === 'large' ? 'left-3.5 size-5' : 'left-2.5 size-4'"
      aria-hidden="true"
    />
    <input
      :id="`${id}-input`"
      ref="input"
      v-model="query"
      type="search"
      role="combobox"
      autocomplete="off"
      spellcheck="false"
      aria-autocomplete="list"
      :aria-expanded="showList"
      :aria-controls="listId"
      :aria-activedescendant="active >= 0 ? optionId(active) : undefined"
      :placeholder="props.placeholder"
      class="w-full rounded-md border bg-background text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-brand"
      :class="props.size === 'large' ? 'py-3 pr-4 pl-11 text-base shadow-sm' : 'py-1.5 pr-3 pl-8 text-sm'"
      @keydown="onKey"
      @focus="open = true"
      @click="open = true"
      @blur="open = false"
    />
    <div
      v-show="showList"
      class="absolute top-full right-0 left-0 z-40 mt-1 overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-lg"
      :class="props.size === 'compact' ? 'sm:left-auto sm:w-[26rem]' : ''"
    >
      <ul :id="listId" role="listbox" aria-label="Search results" class="max-h-[min(28rem,70vh)] overflow-y-auto py-1">
        <template v-for="(o, i) in options" :key="o.key">
          <li v-if="i === 0 && o.kind === 'taxon'" role="presentation" class="px-3 pt-1.5 pb-0.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            Species
          </li>
          <li v-if="i === taxaCount && o.kind === 'region'" role="presentation" class="px-3 pt-2 pb-0.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            Bioregions
          </li>
          <li
            :id="optionId(i)"
            role="option"
            :aria-selected="i === active"
            class="cursor-pointer px-3 py-1.5"
            :class="i === active ? 'bg-muted' : 'hover:bg-muted/60'"
            @mousedown.prevent="go(o)"
            @mousemove="active = i"
          >
            <span class="block text-sm">
              <span class="font-medium">{{ o.primary }}</span>
              <span v-if="o.secondary" class="ml-1.5 italic text-muted-foreground">{{ o.secondary }}</span>
            </span>
            <span class="block text-xs text-muted-foreground">{{ o.meta }}</span>
          </li>
        </template>
      </ul>
      <p v-if="loading && !options.length" class="px-3 py-2 text-sm text-muted-foreground">Searching…</p>
      <p v-else-if="failed" class="px-3 py-2 text-sm text-alert">Search isn’t available just now. Please try again.</p>
      <p v-else-if="results && !options.length" class="px-3 py-2 text-sm text-muted-foreground">
        No threatened taxa or bioregions match “{{ trimmed }}”.
      </p>
      <div class="border-t px-3 py-1.5 text-xs">
        <RouterLink :to="browseTo" class="text-muted-foreground hover:text-foreground hover:underline" @mousedown.prevent @click="open = false">
          Browse all threatened species →
        </RouterLink>
      </div>
    </div>
  </div>
</template>
