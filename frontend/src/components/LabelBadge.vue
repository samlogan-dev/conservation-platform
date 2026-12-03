<script setup lang="ts">
import { computed } from 'vue'
import { toneOf } from '@/lib/insights'

/** A finding's flag as plain coloured text: rust for a signal needing attention, green for recovery. */
const props = defineProps<{ label: string | null; text?: string }>()
const tone = computed(() => toneOf(props.label))
</script>

<template>
  <span
    class="text-sm whitespace-nowrap"
    :class="tone === 'alert' ? 'text-alert' : tone === 'good' ? 'text-good' : 'text-muted-foreground'"
  >
    <slot>{{ text ?? label ?? 'Not flagged' }}</slot>
  </span>
</template>
