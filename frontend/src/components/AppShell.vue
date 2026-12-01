<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { Menu, X } from 'lucide-vue-next'
import { CORPUS_DOI, CORPUS_DOI_URL } from '@/lib/insights'
import { openFeedback } from '@/lib/feedback'
import PreviewBanner from './PreviewBanner.vue'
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

const menuOpen = ref(false)
watch(() => route.fullPath, () => (menuOpen.value = false))
</script>

<template>
  <div class="flex min-h-screen flex-col bg-background text-foreground" :class="{ 'dark theme-night': night }">
    <PreviewBanner />
    <header class="z-30 border-b bg-background/95 backdrop-blur" :class="fullBleed ? '' : 'sticky top-0'">
      <div class="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2.5">
        <RouterLink to="/" class="flex items-center gap-2 font-semibold whitespace-nowrap">
          <span class="inline-block size-2.5 rounded-full bg-brand" aria-hidden="true" />
          Threatened Species Reporting
        </RouterLink>

        <nav aria-label="Main" class="hidden gap-0.5 text-sm md:flex">
          <RouterLink
            v-for="item in nav"
            :key="item.to"
            :to="item.to"
            class="rounded-md px-2.5 py-1.5 whitespace-nowrap hover:bg-muted hover:text-foreground"
            :class="item.match(route.path) ? 'bg-muted text-foreground' : 'text-muted-foreground'"
            :aria-current="item.match(route.path) ? 'page' : undefined"
          >
            {{ item.label }}
          </RouterLink>
        </nav>

        <button
          type="button"
          class="ml-auto rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
          :aria-expanded="menuOpen"
          aria-controls="mobile-nav"
          :aria-label="menuOpen ? 'Close menu' : 'Open menu'"
          @click="menuOpen = !menuOpen"
        >
          <X v-if="menuOpen" class="size-5" />
          <Menu v-else class="size-5" />
        </button>

        <div class="order-last w-full md:order-none md:ml-auto md:w-64 lg:w-72">
          <SiteSearch />
        </div>

        <nav v-if="menuOpen" id="mobile-nav" aria-label="Main" class="order-last -mx-1 flex w-full flex-col text-sm md:hidden">
          <RouterLink
            v-for="item in nav"
            :key="item.to"
            :to="item.to"
            class="rounded-md px-2 py-2 hover:bg-muted"
            :class="item.match(route.path) ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground'"
            :aria-current="item.match(route.path) ? 'page' : undefined"
          >
            {{ item.label }}
          </RouterLink>
        </nav>
      </div>
    </header>

    <main :class="fullBleed ? 'w-full flex-1' : 'mx-auto w-full max-w-6xl flex-1 px-4 py-8'">
      <slot />
    </main>

    <footer class="border-t text-xs text-muted-foreground">
      <div class="mx-auto max-w-6xl space-y-2 px-4 py-5">
        <p>
          Occurrence data: Atlas of Living Australia, nationally threatened (EPBC) taxa, January 2015 – September 2026,
          <a class="underline" :href="CORPUS_DOI_URL" target="_blank" rel="noopener">doi:{{ CORPUS_DOI }}</a>, and the
          contributing datasets it credits. Conservation status is as ALA attaches it.
        </p>
        <p>
          Occurrence records measure recording effort as well as animals and plants: every figure here is a signal to
          investigate, not a population estimate or a listing assessment. Locations are reported at bioregion scale only.
        </p>
        <p class="flex flex-wrap gap-x-4 gap-y-1 pt-1">
          <RouterLink to="/data" class="underline hover:text-foreground">Data &amp; citation</RouterLink>
          <RouterLink to="/methods" class="underline hover:text-foreground">Methods</RouterLink>
          <RouterLink to="/about" class="underline hover:text-foreground">About this preview</RouterLink>
          <button type="button" class="underline hover:text-foreground" @click="openFeedback()">Send feedback</button>
        </p>
      </div>
    </footer>

    <FeedbackDialog />
  </div>
</template>
