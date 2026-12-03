<script setup lang="ts">
import { RouterLink } from 'vue-router'

/**
 * The top of every page: where you are, what this is, the one line of facts that matter, and the
 * actions you can take. Everything else on the page sits below the rule.
 */
defineProps<{
  title: string
  crumbs?: { to: string; label: string }[]
  /** A second name line, e.g. the scientific name (set in italics). */
  sub?: string
  /** One line of key facts, in mono. */
  meta?: string
}>()
</script>

<template>
  <header class="flex flex-wrap items-end gap-x-12 gap-y-5 border-b border-rule pt-2 pb-7 sm:pt-6">
    <div class="min-w-0 flex-[999_1_32rem]">
      <p v-if="crumbs?.length" class="mb-3 text-sm">
        <template v-for="(c, k) in crumbs" :key="c.to">
          <span v-if="k" class="mx-1.5 text-muted-foreground" aria-hidden="true">/</span>
          <RouterLink :to="c.to" class="link">{{ c.label }}</RouterLink>
        </template>
      </p>
      <h1 class="text-3xl leading-tight font-semibold tracking-tight sm:text-[40px]">{{ title }}</h1>
      <p v-if="sub" class="mt-1.5 text-lg text-foreground/75 italic sm:text-xl">{{ sub }}</p>
      <p v-if="meta" class="mt-4 font-mono text-sm text-muted-foreground">{{ meta }}</p>
      <slot />
    </div>
    <div v-if="$slots.actions" class="flex flex-wrap items-center gap-2">
      <slot name="actions" />
    </div>
  </header>
</template>
