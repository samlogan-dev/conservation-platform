<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { Menu, X } from 'lucide-vue-next'
import { CORPUS_DOI, CORPUS_DOI_URL } from '@/lib/insights'
import { openFeedback } from '@/lib/feedback'
import SiteSearch from './SiteSearch.vue'
import FeedbackDialog from './FeedbackDialog.vue'

const route = useRoute()

/** Main navigation. `match` keeps the section lit on the pages that sit under it. */
const nav = [
  { to: '/', label: 'Report', match: (p: string) => p === '/' || p.startsWith('/insights') },
  { to: '/species', label: 'Species', match: (p: string) => p.startsWith('/species') || p.startsWith('/taxa') },
  { to: '/regions', label: 'Bioregions', match: (p: string) => p.startsWith('/regions') },
  {
    to: '/methods',
    label: 'Methods',
    match: (p: string) => ['/methods', '/evaluation', '/runs', '/how-it-works'].some((x) => p.startsWith(x)),
  },
  { to: '/about', label: 'About', match: (p: string) => p.startsWith('/about') || p.startsWith('/data') },
]

// Full-bleed pages (How it works) draw edge to edge on their own dark theme.
const fullBleed = computed(() => route.meta.fullBleed === true)
const night = computed(() => route.meta.theme === 'night')
// The report page leads with its own large search, so the header doesn't repeat it there.
const headerSearch = computed(() => route.path !== '/')

const menuOpen = ref(false)
watch(() => route.fullPath, () => (menuOpen.value = false))
</script>

<template>
  <div class="flex min-h-screen flex-col bg-background text-foreground" :class="{ 'dark theme-night': night }">
    <header class="z-30 border-b bg-background/95 backdrop-blur" :class="fullBleed ? '' : 'sticky top-0'">
      <div class="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3 sm:px-8">
        <RouterLink to="/" class="flex items-baseline gap-2.5 whitespace-nowrap">
          <!-- The mark: Australia in grid cells, one cell flagged. Same drawing as public/logo.svg. -->
          <svg class="h-6 w-auto self-center" viewBox="0 0 17 15" aria-hidden="true">
            <path
              class="fill-foreground"
              d="M13 0h1v1h-1zM7 1h2v1h-2zM13 1h1v1h-1zM6 2h4v1h-4zM12 2h2v1h-2zM4 3h6v1h-6zM12 3h3v1h-3zM2 4h13v1h-13zM1 5h14v1h-14zM0 6h16v1h-16zM0 7h16v1h-16zM0 8h17v1h-17zM0 9h17v1h-17zM1 10h6v1h-6zM9 10h6v1h-6zM16 10h1v1h-1zM2 11h4v1h-4zM10 11h1v1h-1zM12 11h4v1h-4zM13 12h3v1h-3zM13 14h2v1h-2z"
            />
            <path class="fill-alert" d="M15 10h1v1h-1z" />
          </svg>
          <span class="text-lg font-semibold">Field Ledger</span>
        </RouterLink>

        <nav aria-label="Main" class="hidden gap-6 text-[15px] md:flex">
          <RouterLink
            v-for="item in nav"
            :key="item.to"
            :to="item.to"
            class="border-b-2 py-1 whitespace-nowrap hover:text-foreground"
            :class="item.match(route.path) ? 'border-brand font-medium text-foreground' : 'border-transparent text-muted-foreground'"
            :aria-current="item.match(route.path) ? 'page' : undefined"
          >
            {{ item.label }}
          </RouterLink>
        </nav>

        <button
          type="button"
          class="-mr-2 ml-auto flex size-11 items-center justify-center text-muted-foreground hover:text-foreground md:hidden"
          :aria-expanded="menuOpen"
          aria-controls="mobile-nav"
          :aria-label="menuOpen ? 'Close menu' : 'Open menu'"
          @click="menuOpen = !menuOpen"
        >
          <X v-if="menuOpen" class="size-5" />
          <Menu v-else class="size-5" />
        </button>

        <div v-if="headerSearch" class="order-last w-full md:order-none md:ml-auto md:w-64 lg:w-72">
          <SiteSearch />
        </div>

        <nav v-if="menuOpen" id="mobile-nav" aria-label="Main" class="order-last flex w-full flex-col border-t pt-1 text-[15px] md:hidden">
          <RouterLink
            v-for="item in nav"
            :key="item.to"
            :to="item.to"
            class="py-2.5"
            :class="item.match(route.path) ? 'font-medium text-foreground' : 'text-muted-foreground'"
            :aria-current="item.match(route.path) ? 'page' : undefined"
          >
            {{ item.label }}
          </RouterLink>
        </nav>
      </div>
    </header>

    <main :class="fullBleed ? 'w-full flex-1' : 'mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-8'">
      <slot />
    </main>

    <footer class="border-t text-sm text-muted-foreground">
      <div class="mx-auto flex max-w-6xl flex-wrap gap-x-8 gap-y-2 px-4 py-6 sm:px-8">
        <p class="min-w-0">
          Data: Atlas of Living Australia, threatened taxa, Jan 2015 – Sep 2026,
          <a class="underline hover:text-foreground" :href="CORPUS_DOI_URL" target="_blank" rel="noopener">doi:{{ CORPUS_DOI.slice(0, 20) }}…</a>
          <br />
          Signals to check, not listing assessments. Locations at bioregion scale only.
        </p>
        <p class="flex flex-wrap items-baseline gap-x-6 gap-y-1 md:ml-auto">
          <RouterLink to="/data" class="hover:text-foreground hover:underline">Cite</RouterLink>
          <RouterLink to="/methods" class="hover:text-foreground hover:underline">Methods</RouterLink>
          <RouterLink to="/about" class="hover:text-foreground hover:underline">About</RouterLink>
          <button type="button" class="hover:text-foreground hover:underline" @click="openFeedback()">Tell us what’s wrong</button>
        </p>
      </div>
    </footer>

    <FeedbackDialog />
  </div>
</template>
