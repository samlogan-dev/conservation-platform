<script setup lang="ts">
import { RouterLink } from 'vue-router'

/** A friendly dead end: what wasn't found, and where to go instead. */
withDefaults(defineProps<{ what?: string; title?: string }>(), { what: 'page' })
</script>

<template>
  <section class="max-w-2xl py-12 sm:py-20">
    <p class="font-mono text-sm text-muted-foreground">Not found</p>
    <h1 class="mt-3 text-3xl font-semibold tracking-tight sm:text-[40px]">{{ title ?? `We couldn’t find that ${what}` }}</h1>
    <p class="mt-4 text-[17px] text-foreground/80">
      <slot>The link may be out of date, or the page isn’t part of the researcher preview.</slot>
    </p>
    <div class="mt-8 flex flex-wrap gap-2">
      <RouterLink to="/" class="btn">Monthly report</RouterLink>
      <RouterLink to="/species" class="btn-outline">Species</RouterLink>
      <RouterLink to="/regions" class="btn-outline">Bioregions</RouterLink>
    </div>
  </section>
</template>
