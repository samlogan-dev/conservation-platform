<script setup lang="ts">
import { ref } from 'vue'
import { X } from 'lucide-vue-next'
import { CORPUS_DOI, CORPUS_DOI_URL } from '@/lib/insights'
import { openFeedback } from '@/lib/feedback'

/** Sets expectations on every page: a preview, on frozen data. Dismissed for the browser session. */
const KEY = 'crp.previewBannerDismissed'
const read = () => {
  try {
    return sessionStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}
const dismissed = ref(read())
function dismiss() {
  dismissed.value = true
  try {
    sessionStorage.setItem(KEY, '1')
  } catch {
    /* storage blocked: the banner just comes back on the next load */
  }
}
</script>

<template>
  <div v-if="!dismissed" class="border-b border-warn/30 bg-warn-soft text-sm text-foreground" role="region" aria-label="Preview notice">
    <div class="mx-auto flex max-w-6xl items-start gap-3 px-4 py-2">
      <p class="min-w-0 flex-1">
        <strong class="font-semibold">Researcher preview:</strong> data frozen at 30 September 2026 (ALA download, DOI
        <a :href="CORPUS_DOI_URL" target="_blank" rel="noopener" class="break-all underline">{{ CORPUS_DOI }}</a>).
        <button type="button" class="font-medium underline underline-offset-2 hover:text-brand" @click="openFeedback()">
          Tell us what’s wrong.
        </button>
      </p>
      <button
        type="button"
        class="-mr-1 shrink-0 rounded-md p-1 text-muted-foreground hover:bg-background/60 hover:text-foreground"
        aria-label="Dismiss this notice for this session"
        @click="dismiss"
      >
        <X class="size-4" />
      </button>
    </div>
  </div>
</template>
