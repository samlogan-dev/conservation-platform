<script setup lang="ts">
import { useId } from 'vue'

/**
 * One line of a ledger: a signal, its count and the few names to look at first. The whole line is
 * a button that opens its detail in place, so the summary stays short and the detail is one click away.
 */
withDefaults(
  defineProps<{
    title: string
    count: string | number
    tone?: 'alert' | 'good' | 'ink'
    top?: { name: string; value?: string; sciOnly?: boolean }[]
    open: boolean
  }>(),
  { tone: 'ink', top: () => [] },
)
defineEmits<{ toggle: [] }>()
const panel = useId()
const toneText = { alert: 'text-alert', good: 'text-good', ink: 'text-foreground' }
</script>

<template>
  <div class="border-b">
    <h3>
      <button
        type="button"
        class="flex w-full flex-wrap items-baseline gap-x-6 gap-y-2 py-5 text-left hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-brand"
        :aria-expanded="open"
        :aria-controls="panel"
        @click="$emit('toggle')"
      >
        <span class="min-w-0 flex-1 text-lg font-medium sm:w-[13.75rem] sm:flex-none">{{ title }}</span>
        <span class="w-20 shrink-0 text-right font-mono text-[32px] leading-none sm:w-24" :class="toneText[tone]">{{ count }}</span>
        <span class="order-last flex min-w-0 basis-full flex-wrap gap-x-7 gap-y-1 text-[15px] sm:order-none sm:flex-[1_1_26rem]">
          <span v-for="t in top" :key="t.name">
            <span :class="{ italic: t.sciOnly }">{{ t.name }}</span>
            <span v-if="t.value" class="ml-1.5 font-mono text-muted-foreground">{{ t.value }}</span>
          </span>
        </span>
        <span class="w-6 text-center font-mono text-xl text-brand sm:ml-auto" aria-hidden="true">{{ open ? '−' : '+' }}</span>
      </button>
    </h3>
    <div v-if="open" :id="panel" class="pb-8">
      <slot />
    </div>
  </div>
</template>
