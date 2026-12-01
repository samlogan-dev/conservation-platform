<script setup lang="ts">
import { Download } from 'lucide-vue-next'

/** A plain download link to a CSV export (aggregates only, with the citation in its header lines). */
defineProps<{ href: string; label?: string }>()
</script>

<template>
  <a
    :href="href"
    download
    class="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-sm whitespace-nowrap hover:bg-muted"
    title="CSV of these findings, with the data citation in its header lines (up to 5,000 rows)"
  >
    <Download class="size-4" aria-hidden="true" />
    {{ label ?? 'Download CSV' }}
  </a>
</template>
