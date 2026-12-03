<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import { portalApi } from '@/apis/portal'
import { fmt } from '@/lib/insights'
import { useAsync } from '@/lib/useAsync'
import AsyncState from '@/components/AsyncState.vue'
import InsightRow from '@/components/InsightRow.vue'
import NotFound from '@/components/NotFound.vue'
import PageHeader from '@/components/PageHeader.vue'

const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, loading, error, status } = useAsync(
  async () => {
    const [run, insights] = await Promise.all([portalApi.run(id.value), portalApi.insights({ run: id.value, limit: 500 })])
    return { ...run, insights: insights.items }
  },
  [id],
)
const filter = ref('')
const shown = computed(() => (data.value?.insights ?? []).filter((i) => !filter.value || i.insight_type === filter.value))
const types = computed(() => [...new Set((data.value?.insights ?? []).map((i) => i.insight_type))])
const pct = (x: number | null | undefined) => (x === null || x === undefined ? '—' : `${(x * 100).toFixed(1)}%`)
</script>

<template>
  <NotFound v-if="status === 404 || status === 400" title="This run isn’t available in the preview">
    The researcher preview holds only the calculated runs behind the report. The AI-arm runs from the honours evaluation
    aren’t in its database; their scored results are on the
    <RouterLink to="/evaluation" class="link">evaluation page</RouterLink>.
  </NotFound>
  <AsyncState v-else :loading="loading" :error="error">
    <div v-if="data" class="pb-16">
      <PageHeader
        :title="data.run.arm === 'ai' ? `AI run, ${data.run.brief} brief` : 'Calculated run'"
        :crumbs="[{ to: '/evaluation', label: 'Evaluation' }]"
        :meta="[
          data.run.run_id.slice(0, 8),
          data.run.model ?? 'deterministic',
          data.run.prompt_version ?? `params ${data.run.params?.version}`,
          data.run.status,
          new Date(data.run.started_at).toLocaleString('en-AU', { timeZone: 'Australia/Sydney' }),
        ].join('  /  ')"
      >
        <p v-if="data.run.usage?.turns" class="mt-2 font-mono text-sm text-muted-foreground">
          {{ data.run.usage.turns }} turns, {{ data.run.usage.queries }} queries, ~${{ Number(data.run.usage.estimatedCostUsd).toFixed(2) }}
        </p>
      </PageHeader>

      <section v-if="data.comparison" class="border-b py-8">
        <div class="grid gap-x-10 gap-y-6 md:grid-cols-3">
          <div>
            <h2 class="text-sm text-muted-foreground">Reproduction</h2>
            <template v-if="data.comparison.summary.reproduction">
              <p class="mt-1 font-mono text-[32px] leading-none">{{ pct(data.comparison.summary.reproduction.figure_agreement) }}</p>
              <p class="mt-2 text-[15px]">of figures agree; {{ data.comparison.summary.reproduction.matched }} matched, {{ data.comparison.summary.reproduction.unmatched }} unmatched</p>
            </template>
            <p v-else class="mt-1 text-[15px] text-muted-foreground">Open brief: not asked to reproduce.</p>
          </div>
          <div>
            <h2 class="text-sm text-muted-foreground">Discovery</h2>
            <p class="mt-1 font-mono text-[32px] leading-none">{{ pct(data.comparison.summary.discovery_recall_overall) }}</p>
            <p class="mt-2 text-[15px]">of the calculated top findings surfaced</p>
          </div>
          <div>
            <h2 class="text-sm text-muted-foreground">Grounding</h2>
            <p class="mt-1 font-mono text-[32px] leading-none">{{ pct(data.comparison.summary.grounding.numbers_grounded) }}</p>
            <p class="mt-2 text-[15px]">of {{ fmt(data.comparison.summary.grounding.numbers) }} numbers re-run from cited queries</p>
          </div>
        </div>
        <details class="disclosure mt-6">
          <summary>Breakdown</summary>
          <div class="grid gap-6 pb-2 pl-6 text-sm md:grid-cols-3">
            <ul v-if="data.comparison.summary.reproduction" class="space-y-1">
              <li v-for="h in data.comparison.summary.reproduction.headline_counts" :key="h.key">
                <span :class="h.agrees ? 'text-good' : 'text-alert'">{{ h.agrees ? 'agrees' : 'differs' }}</span>
                {{ h.key.replace(':', ' · ') }}: AI {{ fmt(h.ai) }}, calculated {{ fmt(h.calculated) }}
              </li>
            </ul>
            <ul class="space-y-1">
              <li v-for="(v, k) in data.comparison.summary.discovery" :key="k">{{ String(k).replaceAll('_', ' ') }}: {{ v }}</li>
            </ul>
            <div>
              <p>{{ data.comparison.summary.grounding.queries_reproduced }}/{{ data.comparison.summary.grounding.queries_cited }} cited queries reproduce.</p>
              <ul v-if="data.comparison.ungrounded?.length" class="mt-2 space-y-1">
                <li v-for="u in data.comparison.ungrounded" :key="u.insight_id">
                  <span class="font-mono">{{ u.ungrounded.map((x: any) => `${x.path}=${x.value}`).join(', ') }}</span>:
                  {{ u.summary.slice(0, 120) }}…
                </li>
              </ul>
            </div>
          </div>
          <p class="pl-6 text-sm text-muted-foreground">
            Scorer {{ data.comparison.scorer_version }}, against calculated run {{ data.comparison.calculated_run_id.slice(0, 8) }}.
          </p>
        </details>
      </section>

      <section class="pt-8">
        <div class="flex flex-wrap items-end justify-between gap-3 border-b border-rule pb-3">
          <h2 class="text-[22px] font-semibold">Findings <span class="font-mono text-base text-muted-foreground">{{ data.insights.length }}</span></h2>
          <div class="flex flex-col gap-1.5">
            <label for="run-type" class="text-sm text-muted-foreground">Kind</label>
            <select id="run-type" v-model="filter" class="field">
              <option value="">All kinds</option>
              <option v-for="t in types" :key="t" :value="t">{{ t }}</option>
            </select>
          </div>
        </div>
        <ul><InsightRow v-for="i in shown" :key="i.insight_id" :insight="i" show-type /></ul>
      </section>
    </div>
  </AsyncState>
</template>
