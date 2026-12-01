<script setup lang="ts">
defineProps<{ loading: boolean; error: string | null }>()
const dev = import.meta.env.DEV
</script>

<template>
  <p v-if="loading" class="py-10 text-center text-sm text-muted-foreground">Loading…</p>
  <div v-else-if="error" class="rounded-md border border-alert/30 bg-alert-soft p-4 text-sm text-alert">
    <p>This could not be loaded ({{ error }}). Try again in a moment; if it keeps happening, please tell us through the feedback link at the foot of the page.</p>
    <p v-if="dev" class="mt-1 text-xs">
      Dev: is the backend running (<code>npm run dev</code> in <code>backend/</code>) with Postgres up?
    </p>
  </div>
  <slot v-else />
</template>
