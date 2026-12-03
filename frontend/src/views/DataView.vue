<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { Check, Copy, ExternalLink } from 'lucide-vue-next'
import { portalApi } from '@/apis/portal'
import { CORPUS_DOI, CORPUS_DOI_URL, PLATFORM_CITATION, fmt } from '@/lib/insights'
import { useAsync } from '@/lib/useAsync'
import AsyncState from '@/components/AsyncState.vue'
import PageHeader from '@/components/PageHeader.vue'

/** Attribution, licences, how to cite, and what the platform never shows. */
const LIMIT = 25
const datasets = useAsync(() => portalApi.datasets(LIMIT))
const summary = useAsync(() => portalApi.summary())

const SHOWN = 10
const allDatasets = ref(false)
const copied = ref(false)
async function copyCitation() {
  try {
    await navigator.clipboard.writeText(PLATFORM_CITATION)
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch {
    /* clipboard blocked: the text is selectable */
  }
}
const KIND_TEXT: Record<string, string> = { wild: 'Wild', managed: 'Managed populations', telemetry: 'Telemetry (excluded)' }
</script>

<template>
  <div class="pb-16">
    <PageHeader
      title="Data and citation"
      :meta="summary.data.value ? `${fmt(summary.data.value.corpus.analysable_records)} records  /  ${fmt(summary.data.value.corpus.taxa)} taxa  /  ${fmt(summary.data.value.corpus.datasets)} datasets  /  Jan 2015 – Sep 2026` : undefined"
    />

    <!-- What a researcher needs from this page: how to cite. -->
    <section class="grid gap-x-10 gap-y-4 border-b py-10 lg:grid-cols-[13.75rem_minmax(0,1fr)]">
      <h2 class="text-xl font-semibold">How to cite</h2>
      <div class="max-w-3xl">
        <p class="text-[17px]">Cite both the Atlas download and the platform whenever you use a figure from here.</p>
        <dl class="mt-5 space-y-5">
          <div>
            <dt class="text-sm text-muted-foreground">The data (Atlas of Living Australia download)</dt>
            <dd class="mt-1.5">
              <a :href="CORPUS_DOI_URL" target="_blank" rel="noopener" class="inline-flex items-center gap-1.5 font-mono text-[15px] break-all text-brand underline underline-offset-2">
                doi:{{ CORPUS_DOI }} <ExternalLink class="size-4 shrink-0" aria-hidden="true" />
              </a>
            </dd>
          </div>
          <div>
            <dt class="text-sm text-muted-foreground">The platform</dt>
            <dd class="mt-1.5 border bg-card p-4 font-mono text-[13px] leading-relaxed">{{ PLATFORM_CITATION }}</dd>
          </div>
        </dl>
        <div class="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
          <button type="button" class="btn-outline" @click="copyCitation">
            <Check v-if="copied" class="size-4 text-good" aria-hidden="true" />
            <Copy v-else class="size-4" aria-hidden="true" />
            {{ copied ? 'Copied' : 'Copy citation' }}
          </button>
          <span class="text-sm text-muted-foreground">Each species page has its own citation, with the report month and parameters version.</span>
        </div>
        <details class="disclosure mt-4">
          <summary>Exports, versions and the preview</summary>
          <p class="pb-2 pl-6 text-[15px] text-foreground/80">
            CSV exports carry the same citation and the DOI in their header lines. This is a preview: figures can change as the
            method is corrected, so note the date you accessed them and the parameters version shown on
            <RouterLink to="/methods" class="link">Methods</RouterLink>.
          </p>
        </details>
      </div>
    </section>

    <section class="grid gap-x-10 gap-y-4 border-b py-10 lg:grid-cols-[13.75rem_minmax(0,1fr)]">
      <h2 class="text-xl font-semibold">Licences</h2>
      <div class="max-w-3xl text-[17px]">
        <p>
          Each dataset carries its own licence. Most are Creative Commons, but <strong class="font-medium">some are
          non-commercial (CC BY-NC)</strong>: check every dataset behind a figure before reuse, and especially before any
          commercial use.
        </p>
        <p class="mt-3 text-[15px] text-muted-foreground">Status (EPBC category) and taxonomy are as the Atlas attaches them to the download.</p>
      </div>
    </section>

    <section class="grid gap-x-10 gap-y-4 border-b py-10 lg:grid-cols-[13.75rem_minmax(0,1fr)]">
      <h2 class="text-xl font-semibold">Where it comes from</h2>
      <div class="min-w-0 max-w-3xl">
        <p class="text-[17px]">
          The <a href="https://www.ala.org.au" target="_blank" rel="noopener" class="link">Atlas of Living Australia</a>
          aggregates records from museums, herbaria, agencies, research projects and citizen science. Thanks to every observer,
          collector and data manager behind them.
        </p>
        <AsyncState :loading="datasets.loading.value" :error="datasets.error.value">
          <template v-if="datasets.data.value">
            <table class="mt-6 w-full border-collapse text-[15px]">
              <thead>
                <tr class="border-b border-rule text-left text-[13px] text-muted-foreground">
                  <th scope="col" class="py-2.5 pr-4 font-normal">Largest contributing datasets</th>
                  <th scope="col" class="hidden py-2.5 pr-4 font-normal sm:table-cell">Kind</th>
                  <th scope="col" class="py-2.5 text-right font-normal">Records</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="d in allDatasets ? datasets.data.value.items : datasets.data.value.items.slice(0, SHOWN)" :key="d.data_resource_uid" class="border-b">
                  <td class="py-2.5 pr-4">
                    <a :href="`https://collections.ala.org.au/public/show/${encodeURIComponent(d.data_resource_uid)}`" target="_blank" rel="noopener" class="hover:underline">
                      {{ d.name || d.data_resource_uid }}
                    </a>
                  </td>
                  <td class="hidden py-2.5 pr-4 text-muted-foreground sm:table-cell">{{ KIND_TEXT[d.kind] ?? d.kind }}</td>
                  <td class="py-2.5 text-right font-mono">{{ fmt(d.records) }}</td>
                </tr>
              </tbody>
            </table>
            <p class="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[15px]">
              <button v-if="datasets.data.value.items.length > SHOWN" type="button" class="link" @click="allDatasets = !allDatasets">
                {{ allDatasets ? 'Fewer' : `Top ${datasets.data.value.items.length}` }}
              </button>
              <a :href="CORPUS_DOI_URL" target="_blank" rel="noopener" class="link">All {{ fmt(datasets.data.value.total) }} on the DOI page</a>
            </p>
          </template>
        </AsyncState>
      </div>
    </section>

    <section id="privacy" class="grid scroll-mt-24 gap-x-10 gap-y-4 py-10 lg:grid-cols-[13.75rem_minmax(0,1fr)]">
      <h2 class="text-xl font-semibold">Privacy and sensitive species</h2>
      <div class="max-w-3xl">
        <p class="text-[17px]">
          Aggregates only, at bioregion scale or coarser. No record’s coordinates and no observer’s identity are ever shown or
          exported.
        </p>
        <details class="disclosure mt-3">
          <summary>How that’s done</summary>
          <ul class="list-disc space-y-1.5 pb-2 pl-11 text-[15px] text-foreground/80">
            <li>Precise locations are kept in the database so grids and bioregions can be calculated, but are never served. That protects sensitive species whether or not the Atlas already generalises them.</li>
            <li>Observer and collector identities are replaced with irreversible pseudonyms when the data is loaded.</li>
            <li>Notable records of protected taxa are held back from the report.</li>
            <li>Feedback you send is handled as described on <RouterLink to="/about#feedback" class="link">About</RouterLink>.</li>
          </ul>
        </details>
      </div>
    </section>
  </div>
</template>
