<script setup lang="ts">
import { MessageSquare } from 'lucide-vue-next'
import { openFeedback, type FeedbackContext } from '@/lib/feedback'

/** Opens the feedback dialog about one insight, taxon or bioregion (or the site, with no context). */
const props = withDefaults(defineProps<{ context?: FeedbackContext; label?: string; variant?: 'quiet' | 'outline' }>(), {
  label: 'Comment',
  variant: 'quiet',
})
</script>

<template>
  <button
    type="button"
    class="inline-flex items-center gap-1 whitespace-nowrap"
    :class="
      props.variant === 'outline'
        ? 'rounded-md border px-2.5 py-1 text-sm hover:bg-muted'
        : 'text-xs text-muted-foreground hover:text-foreground'
    "
    @click="openFeedback(props.context)"
  >
    <MessageSquare :class="props.variant === 'outline' ? 'size-4' : 'size-3.5'" aria-hidden="true" />
    {{ props.label }}
  </button>
</template>
