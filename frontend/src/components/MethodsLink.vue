<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { Info } from 'lucide-vue-next'
import type { InsightType } from '@/apis/portal'
import { methodsHref } from '@/lib/insights'

/** "How this is calculated": the Methods section for an insight type. */
defineProps<{ type: InsightType; label?: string; compact?: boolean }>()
</script>

<template>
  <RouterLink
    :to="methodsHref(type)"
    class="inline-flex items-center gap-1 text-xs whitespace-nowrap text-muted-foreground hover:text-foreground hover:underline"
    :title="compact ? 'How this is calculated' : undefined"
    :aria-label="compact ? 'How this is calculated' : undefined"
  >
    <Info class="size-3.5" aria-hidden="true" />
    <span v-if="!compact">{{ label ?? 'How this is calculated' }}</span>
  </RouterLink>
</template>
