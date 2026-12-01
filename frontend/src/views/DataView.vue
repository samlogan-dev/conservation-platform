<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { Check, Copy, ExternalLink } from 'lucide-vue-next'
import { portalApi } from '@/apis/portal'
import { CORPUS_DOI, CORPUS_DOI_URL, PLATFORM_CITATION, fmt } from '@/lib/insights'
import { useAsync } from '@/lib/useAsync'
import AsyncState from '@/components/AsyncState.vue'

/** Attribution, licences, how to cite, and what the platform never shows. */
const LIMIT = 25
const datasets = useAsync(() => portalApi.datasets(LIMIT))
const summary = useAsync(() => portalApi.summary())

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
  <article class="max-w-3xl">
    <p class="text-sm font-medium text-brand">Data &amp; citation</p>
    <h1 class="mt-1 text-3xl font-semibold tracking-tight">Where the data comes from, and how to cite it</h1>

    <section class="mt-8">
      <h2 class="text-xl font-semibold">The Atlas of Living Australia and its contributors</h2>
      <div class="mt-2 space-y-3">
        <p>
          Every record here comes from the <a href="https://www.ala.org.au" target="_blank" rel="noopener" class="underline">Atlas
          of Living Australia</a> (ALA), which aggregates occurrence data from museums and herbaria, state and territory
          agencies, research projects, citizen-science programmes and many others. The platform would not exist without them,
          and without the observers, collectors and data managers behind each dataset.
        </p>
        <p>
          The corpus is a single ALA download of occurrence records for nationally threatened (EPBC-listed) taxa, January
          2015 to 30 September 2026, frozen for this preview:
        </p>
        <p class="rounded-md border bg-muted/40 p-3 text-sm">
          <a :href="CORPUS_DOI_URL" target="_blank" rel="noopener" class="inline-flex items-center gap-1 font-mono break-all underline">
            doi:{{ CORPUS_DOI }} <ExternalLink class="size-3.5 shrink-0" aria-hidden="true" />
          </a>
          <span v-if="summary.data.value" class="mt-1 block text-muted-foreground">
            {{ fmt(summary.data.value.corpus.analysable_records) }} analysable records of {{ fmt(summary.data.value.corpus.taxa) }}
            taxa from {{ fmt(summary.data.value.corpus.datasets) }} datasets; latest record {{ summary.data.value.corpus.latest_record }}.
          </span>
        </p>
        <p>
          The DOI landing page lists every contributing dataset and the query that produced the download. Cite it, as well as
          the platform, whenever you use a figure from here.
        </p>
      </div>
    </section>

    <section class="mt-10">
      <h2 class="text-xl font-semibold">Licences</h2>
      <div class="mt-2 space-y-3">
        <p>
          Each contributing dataset carries its own licence, set by its provider. Most are Creative Commons, but they differ:
          some require attribution only (CC BY), and <strong>some are non-commercial (CC BY-NC)</strong>. The figures here
          are aggregates of many datasets, so check the licence of every dataset behind a figure on its ALA page before any
          reuse, and especially before any commercial use.
        </p>
        <p class="text-sm text-muted-foreground">
          Status (EPBC category) and taxonomy are as ALA attaches them to the download.
        </p>
      </div>
    </section>

    <section class="mt-10">
      <h2 class="text-xl font-semibold">How to cite the platform</h2>
      <div class="mt-2 flex items-start gap-2 rounded-md border bg-muted/40 p-3">
        <p class="min-w-0 flex-1 text-sm">{{ PLATFORM_CITATION }}</p>
        <button
          type="button"
          class="inline-flex shrink-0 items-center gap-1 rounded-md border bg-background px-2 py-1 text-xs hover:bg-muted"
          @click="copyCitation"
        >
          <Check v-if="copied" class="size-3.5 text-good" aria-hidden="true" />
          <Copy v-else class="size-3.5" aria-hidden="true" />
          {{ copied ? 'Copied' : 'Copy' }}
        </button>
      </div>
      <p class="mt-2 text-sm text-muted-foreground">
        CSV exports carry the same citation and the DOI in their header lines. This is a preview: figures can change as the
        method is corrected, so please note the date you accessed them and the parameters version shown on
        <RouterLink to="/methods" class="underline">Methods</RouterLink>.
      </p>
    </section>

    <section class="mt-10">
      <h2 class="text-xl font-semibold">Top contributing datasets</h2>
      <p class="mt-1 text-sm text-muted-foreground">By number of analysable records in the corpus. Each links to its page on the Atlas, with its provider, licence and citation.</p>
      <AsyncState :loading="datasets.loading.value" :error="datasets.error.value">
        <template v-if="datasets.data.value">
          <div class="mt-3 overflow-x-auto">
            <table class="w-full text-sm">
              <thead class="border-b text-left text-muted-foreground">
                <tr>
                  <th class="px-2 py-2 font-medium">Dataset</th>
                  <th class="hidden px-2 py-2 font-medium sm:table-cell">Kind</th>
                  <th class="px-2 py-2 text-right font-medium">Records</th>
                </tr>
              </thead>
              <tbody class="divide-y">
                <tr v-for="d in datasets.data.value.items" :key="d.data_resource_uid">
                  <td class="px-2 py-2">
                    <a
                      :href="`https://collections.ala.org.au/public/show/${encodeURIComponent(d.data_resource_uid)}`"
                      target="_blank"
                      rel="noopener"
                      class="hover:underline"
                    >
                      {{ d.name || d.data_resource_uid }}
                    </a>
                  </td>
                  <td class="hidden px-2 py-2 text-muted-foreground sm:table-cell">{{ KIND_TEXT[d.kind] ?? d.kind }}</td>
                  <td class="px-2 py-2 text-right tabular-nums">{{ fmt(d.records) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-if="datasets.data.value.total > datasets.data.value.items.length" class="mt-2 text-xs text-muted-foreground">
            The top {{ datasets.data.value.items.length }} of {{ fmt(datasets.data.value.total) }} contributing datasets. The
            full list is on the <a :href="CORPUS_DOI_URL" target="_blank" rel="noopener" class="underline">DOI landing page</a>.
          </p>
        </template>
      </AsyncState>
    </section>

    <section id="privacy" class="mt-10 scroll-mt-24">
      <h2 class="text-xl font-semibold">Privacy and sensitive species</h2>
      <ul class="mt-2 list-disc space-y-1.5 pl-5">
        <li>
          The site and its exports show <strong>aggregates only, at bioregion scale or coarser</strong>: counts, areas,
          rates and dates. They never show a record’s coordinates.
        </li>
        <li>
          Precise locations are kept in the database, so that grids and bioregions can be calculated, but are never served.
          This protects sensitive species whose locations the Atlas already generalises, and those it doesn’t.
        </li>
        <li>
          Observer and collector identities are replaced with irreversible pseudonyms when the data is loaded, and are never
          shown or exported.
        </li>
        <li>
          Feedback you send is handled as described on <RouterLink to="/about#feedback" class="underline">About</RouterLink>.
        </li>
      </ul>
    </section>
  </article>
</template>
