<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import '@fontsource-variable/newsreader/opsz.css'
import '@fontsource-variable/hanken-grotesk'
import { portalApi } from '@/apis/portal'
import { regionOutlines } from '@/lib/geo'
import { ALERT, MANAGED, RECORDS_PER_DOT, createPipelineScene } from '@/lib/pipelineScene'
import { audit, corpus, insights, stories } from '@/lib/howItWorksData'

const findingTotal = insights.reduce((a, i) => a + i.count, 0)

const canvas = ref<HTMLCanvasElement | null>(null)
const sections = ref<HTMLElement[]>([])
const fmt = (n: number) => n.toLocaleString('en-AU')

let scene: ReturnType<typeof createPipelineScene> | null = null

/** Scene index from where the section centres sit against the middle of the viewport. */
function progress() {
  const mid = window.innerHeight / 2
  const centres = sections.value.map((el) => {
    const r = el.getBoundingClientRect()
    return r.top + r.height / 2
  })
  if (!centres.length || mid <= centres[0]) return 0
  for (let i = 0; i < centres.length - 1; i++)
    if (mid <= centres[i + 1]) return i + (mid - centres[i]) / (centres[i + 1] - centres[i])
  return centres.length - 1
}
const onScroll = () => scene?.setProgress(progress())

onMounted(async () => {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  scene = createPipelineScene(canvas.value!, { reducedMotion })
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll)
  onScroll()
  const [outlines, currency] = await Promise.allSettled([
    regionOutlines(),
    portalApi.currency(),
    document.fonts.load('16px "Hanken Grotesk Variable"'),
    document.fonts.load('20px "Newsreader Variable"'),
  ])
  scene?.setData({
    outlines: outlines.status === 'fulfilled' ? outlines.value : null,
    months: currency.status === 'fulfilled' ? (currency.value as Awaited<ReturnType<typeof portalApi.currency>>).months : null,
  })
})

onBeforeUnmount(() => {
  scene?.destroy()
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onScroll)
})

const setSection = (i: number) => (el: unknown) => {
  if (el) sections.value[i] = el as HTMLElement
}
</script>

<template>
  <div class="hiw">
    <div class="relative">
      <canvas ref="canvas" class="sticky top-0 block h-screen w-full" aria-hidden="true" />

      <div class="steps">
        <section :ref="setSection(0)" class="step step-hero">
          <div class="panel">
            <h1>How two million sightings become one monthly report</h1>
            <p class="lede">
              Every dot is about {{ fmt(Math.round(RECORDS_PER_DOT / 100) * 100) }} records of a threatened plant or animal seen in Australia
              since 2015. Scroll to follow them through the platform.
            </p>
            <p class="cue" aria-hidden="true"><span class="cue-line" />Scroll</p>
          </div>
        </section>

        <section :ref="setSection(1)" class="step">
          <div class="panel">
            <h2>They come from {{ corpus.datasets }} different places</h2>
            <p>
              Birdwatchers logging trips on eBird, state government surveys, museum collections, people with phone apps.
              The Atlas of Living Australia gathers them in one place, but nobody reads them all together.
            </p>
          </div>
        </section>

        <section :ref="setSection(2)" class="step">
          <div class="panel">
            <h2>We take one download and freeze it</h2>
            <p>
              All {{ fmt(corpus.records) }} records arrive as a single file with a permanent DOI. Every number on this
              site is calculated from that file, so anyone can check our work against exactly the same data.
            </p>
          </div>
        </section>

        <section :ref="setSection(3)" class="step">
          <div class="panel">
            <h2>Some records would tell the wrong story</h2>
            <p>
              A tracking collar on one turtle can log thousands of points, so tracking data is set aside. Animals released
              into fenced sanctuaries stay in, but <span class="mark" :style="{ color: MANAGED }">marked as managed</span>,
              so a new sanctuary doesn’t look like a species recovering.
            </p>
          </div>
        </section>

        <section :ref="setSection(4)" class="step">
          <div class="panel">
            <h2>The latest months are always incomplete</h2>
            <p>
              Many datasets reach the Atlas months to a year late, so recent months look emptier than they were. Trends
              compare two settled three-year windows instead. Only silence and unusual sightings use the newest data.
            </p>
          </div>
        </section>

        <section :ref="setSection(5)" class="step">
          <div class="panel">
            <h2>Two readers, one database</h2>
            <p>
              A calculator runs fixed formulas we wrote by hand. An AI analyst, Claude, writes its own database queries
              and decides for itself what matters. The AI never sees the calculator’s answers, so each can be checked
              against the other.
            </p>
          </div>
        </section>

        <section :ref="setSection(6)" class="step">
          <div class="panel">
            <h2>Five questions a practitioner needs answered</h2>
            <p>
              We didn’t start from the data. We started from what someone protecting threatened species would most want
              on one page each month, drawing on listing criteria, the national Threatened Species Action Plan and the
              monitoring literature. Both readers answer the same five questions.
            </p>
            <ol class="questions">
              <li>Which species have gone quiet?</li>
              <li>Is a species’ range shrinking?</li>
              <li>Is it being seen less, for the effort?</li>
              <li>Where are several species shifting together?</li>
              <li>What’s new or unusual this month?</li>
            </ol>
            <p>
              This month that makes {{ fmt(findingTotal) }} findings, one dot each. The
              <span class="mark" :style="{ color: ALERT }">red ones</span> need attention.
            </p>
          </div>
        </section>

        <section :ref="setSection(7)" class="step">
          <div class="panel">
            <h2>1. Which species have gone quiet?</h2>
            <p>
              A species with no record for three years, or too few to judge, is where survey effort is most needed, and
              may be a loss nobody has noticed. This month: 376 species silent nationally, 322 more with too little data to
              judge, and 184 cases of a species going quiet in one region while still seen elsewhere.
            </p>
            <h3>Why it’s useful</h3>
            <p>
              Silence isn’t proof of decline. Often it means nobody has been looking. Either way it shows a practitioner where the next survey would do the most good, and catches a possible loss before it goes unnoticed for years.
            </p>
            <div class="actions">
              <RouterLink to="/insights/silent_species" class="action">Open silent species</RouterLink>
            </div>
          </div>
        </section>

        <section :ref="setSection(8)" class="step">
          <div class="panel">
            <h2>2. Is a species’ range shrinking?</h2>
            <p>
              We compare the area each species is recorded in, 2017–19 against 2022–24, in the same terms used when
              species are officially assessed for listing. 35 contracted by 30% or more. Most of the 228 expansions reflect
              more people recording, so a contraction is the stronger signal.
            </p>
            <h3>Why it’s useful</h3>
            <p>
              Range size is one of the criteria species are officially listed on, so a shrinking range is evidence a listing assessment can use. Recording grew a lot over these years, so a range that shrinks anyway is a stronger warning than an expansion is good news.
            </p>
          </div>
        </section>

        <section :ref="setSection(9)" class="step">
          <div class="panel">
            <h2>Two collapses that look the same</h2>
            <p>
              Both species seem to have lost most of their range. The confidence note attached to every finding tells them
              apart. The Regent Honeyeater is still recorded about as often, mostly by sources still running: a contraction
              worth taking seriously. Every earlier Pacific Ridley record came from sources that have since stopped: a gap
              in the data, not in the turtles.
            </p>
            <div class="actions">
              <RouterLink to="/insights/range_change" class="action">Open range change</RouterLink>
            </div>
          </div>
        </section>

        <section :ref="setSection(10)" class="step">
          <div class="panel">
            <h2>3. Is it being seen less, for the effort?</h2>
            <p>
              Raw counts rise and fall with how many people are out looking. So we measure how often a species turns up
              where people are recording others of its kind. It is the closest sightings get to “is it declining?” for the
              many species no formal monitoring covers. 26 species declined nationally, and 67 more in particular regions.
            </p>
            <h3>Why it’s useful</h3>
            <p>
              It is the nearest thing to a trend for species with no monitoring programme. The national Threatened Species Index follows a few hundred species from structured surveys; this adds a monthly early warning for many it doesn’t cover.
            </p>
          </div>
        </section>

        <section :ref="setSection(11)" class="step">
          <div class="panel">
            <h2>A frog seen less, while people looked harder</h2>
            <p>
              Frog recording within the Booroolong Frog’s range more than doubled, from {{ stories.frog.visits[0] }} to
              {{ stories.frog.visits[1] }} places-and-months. Yet the frog turned up in fewer of them:
              {{ stories.frog.detections[0] }} before, {{ stories.frog.detections[1] }} after. Its reporting rate fell by
              {{ Math.round(-stories.frog.change * 100) }}%, one of the steepest declines in the report.
            </p>
            <div class="actions">
              <RouterLink :to="`/taxa/${encodeURIComponent(stories.frog.taxon)}`" class="action">
                Open the Booroolong Frog
              </RouterLink>
            </div>
          </div>
        </section>

        <section :ref="setSection(12)" class="step">
          <div class="panel">
            <h2>4. Where are several species shifting together?</h2>
            <p>
              When many threatened species change in one region at once, it points to the place rather than any one
              species, which is how the national Action Plan organises its priority places. Four regions show species
              declining together, and two show them increasing.
            </p>
            <h3>Why it’s useful</h3>
            <p>
              Conservation is planned by place as well as by species. When several species move together, something about the place may be at work, so it is worth investigating across the whole region rather than one species at a time.
            </p>
          </div>
        </section>

        <section :ref="setSection(13)" class="step">
          <div class="panel">
            <h2>Kangaroo Island, after the fires</h2>
            <p>
              In the Kanmantoo bioregion, which takes in Kangaroo Island, {{ stories.kanmantoo.increased }} of the
              {{ stories.kanmantoo.assessed }} threatened species assessed are being recorded more often than before the
              2019–20 fires, relative to how hard people are looking. By chance you would expect about two. It is the
              strongest regional signal in the report. The data can’t say why, so it is a lead to follow, not proof of
              recovery.
            </p>
            <div class="actions">
              <RouterLink :to="`/regions/${stories.kanmantoo.region}`" class="action">Open Kanmantoo</RouterLink>
            </div>
          </div>
        </section>

        <section :ref="setSection(14)" class="step">
          <div class="panel">
            <h2>5. What’s new or unusual this month?</h2>
            <p>
              Sightings far from anywhere a species has been recorded, in a region for the first time, or out of season.
              This is what makes a monthly report worth reading. There are 41 this month, each one to check before
              believing.
            </p>
            <h3>Why it’s useful</h3>
            <p>
              A surprising record can be the first sign of a species turning up somewhere new, or an error that would otherwise creep into later analysis. Flagging it each month lets someone check while the record is fresh.
            </p>
          </div>
        </section>

        <section :ref="setSection(15)" class="step">
          <div class="panel">
            <h2>A tree-rat {{ fmt(stories.treeRat.km) }} km from home</h2>
            <p>
              All 705 of the Brush-tailed Tree-rat’s other records since 2015 are from the Top End. This month, one
              appeared on the Victorian coast. The platform doesn’t believe it or delete it. It
              <span class="mark" :style="{ color: ALERT }">flags it for someone to check</span>, because a far-flung
              sighting is as often an error as a discovery.
            </p>
            <div class="actions">
              <RouterLink to="/insights/notable_record" class="action">Open notable records</RouterLink>
            </div>
          </div>
        </section>

        <section :ref="setSection(16)" class="step">
          <div class="panel">
            <h2>Then we mark the AI’s work</h2>
            <p>
              The calculator’s answers are the reference. Told exactly how each question is defined, the AI found 84% of
              the calculator’s top findings. Given only the names of the five questions, 55%. Left to itself, 26%. More
              than 99% of the numbers it reported re-run exactly against the database.
            </p>
            <div class="actions">
              <RouterLink to="/evaluation" class="action">Open the evaluation</RouterLink>
            </div>
          </div>
        </section>

        <section :ref="setSection(17)" class="step">
          <div class="panel">
            <h2>The AI checked our work, too</h2>
            <p>
              Left to explore on its own, the AI noticed that about {{ fmt(audit.havenRecords) }} NSW records came from
              fenced sanctuaries but were labelled as wild animals. The calculator had trusted the label. We checked it,
              fixed it, and {{ audit.rulesFromAi }} of the platform’s {{ audit.rules }} sanctuary rules now come from
              things the AI found.
            </p>
          </div>
        </section>

        <section :ref="setSection(18)" class="step step-end">
          <div class="panel">
            <h2>Every month, for every threatened species</h2>
            <p>
              Each month the platform turns the whole Atlas into a short list of species and places worth a closer look.
              By hand, the same report would take about 55,000 searches. The platform does it for all
              {{ fmt(corpus.taxa) }} listed species and subspecies at once, with the history back to 2015 to compare
              against.
            </p>
            <div class="actions">
              <RouterLink to="/" class="action action-primary">Open the September 2026 report</RouterLink>
              <RouterLink to="/evaluation" class="action">See how the AI was scored</RouterLink>
            </div>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.hiw {
  --night: #0e2629;
  --mist: #e6eee8;
  --lichen: #93ada3;
  background: var(--night);
  color: var(--mist);
  font-family: 'Hanken Grotesk Variable', system-ui, sans-serif;
}

.steps {
  position: relative;
  margin-top: -100vh;
  pointer-events: none;
}

.step {
  min-height: 115vh;
  display: flex;
  align-items: center;
  padding: 0 6vw;
}
.step-hero {
  min-height: calc(100vh - 57px);
}
.step-hero .panel {
  max-width: min(36rem, 38vw);
}
.step-end {
  min-height: 100vh;
}

.panel {
  max-width: 27rem;
  pointer-events: auto;
}

h1,
h2 {
  font-family: 'Newsreader Variable', Georgia, serif;
  font-weight: 360;
  letter-spacing: -0.015em;
  text-wrap: balance;
}
h1 {
  font-size: clamp(2.5rem, 4.6vw, 4.4rem);
  line-height: 1.02;
  margin-bottom: 1.5rem;
}
h3 {
  margin: 1.4rem 0 0.4rem;
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--mist);
}
h2 {
  font-size: clamp(1.75rem, 2.6vw, 2.5rem);
  line-height: 1.08;
  margin-bottom: 1.1rem;
}
p {
  font-size: 1.0625rem;
  line-height: 1.62;
  color: color-mix(in oklab, var(--mist) 82%, var(--night));
  max-width: 34em;
}
.lede {
  font-size: 1.1875rem;
}
.mark {
  font-weight: 600;
}

.questions {
  margin: 1.25rem 0;
  padding-left: 1.4rem;
  list-style: decimal;
  font-size: 1.0625rem;
  line-height: 1.5;
}
.questions li {
  padding-left: 0.3rem;
  margin-bottom: 0.25rem;
}
.questions li::marker {
  color: var(--lichen);
  font-variant-numeric: tabular-nums;
}

.cue {
  margin-top: 3rem;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  font-size: 0.875rem;
  color: var(--lichen);
}
.cue-line {
  display: inline-block;
  width: 2.5rem;
  height: 1px;
  background: currentColor;
  transform-origin: left;
  animation: cue 2.4s ease-in-out infinite;
}
@keyframes cue {
  0%,
  100% {
    transform: scaleX(0.3);
  }
  50% {
    transform: scaleX(1);
  }
}


.actions {
  margin-top: 2rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}
.action {
  border: 1px solid color-mix(in oklab, var(--mist) 30%, transparent);
  border-radius: 999px;
  padding: 0.65rem 1.15rem;
  font-size: 0.9375rem;
  font-weight: 550;
  transition: background-color 0.15s, border-color 0.15s;
}
.action:hover {
  border-color: var(--mist);
}
.action-primary {
  background: var(--mist);
  color: var(--night);
  border-color: var(--mist);
}
.action-primary:hover {
  background: #fff;
}
.action:focus-visible {
  outline: 2px solid #f2c14e;
  outline-offset: 3px;
}

@media (max-width: 959px) {
  .step {
    align-items: flex-end;
    padding: 0 16px 8vh;
  }
  .panel {
    max-width: none;
    background: color-mix(in oklab, var(--night) 86%, transparent);
    backdrop-filter: blur(6px);
    border-radius: 14px;
    padding: 1.25rem;
  }
  .step-hero .panel {
    max-width: none;
    background: none;
    backdrop-filter: none;
    padding: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cue-line {
    animation: none;
  }
}
</style>
