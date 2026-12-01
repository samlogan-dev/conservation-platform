<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { SearchX } from 'lucide-vue-next'

/** A friendly dead end: what wasn't found, and where to go instead. */
withDefaults(defineProps<{ what?: string; title?: string }>(), { what: 'page' })
</script>

<template>
  <section class="mx-auto max-w-xl py-12 text-center">
    <SearchX class="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
    <h1 class="mt-3 text-2xl font-semibold">{{ title ?? `We couldn’t find that ${what}` }}</h1>
    <p class="mt-2 text-muted-foreground">
      <slot>
        The link may be out of date, or the page isn’t part of the researcher preview. Try the search above, or start from
        the report.
      </slot>
    </p>
    <div class="mt-6 flex flex-wrap justify-center gap-2 text-sm">
      <RouterLink to="/" class="btn">Monthly report</RouterLink>
      <RouterLink to="/species" class="rounded-md border px-3 py-1 hover:bg-muted">Species</RouterLink>
      <RouterLink to="/regions" class="rounded-md border px-3 py-1 hover:bg-muted">Bioregions</RouterLink>
    </div>
  </section>
</template>
