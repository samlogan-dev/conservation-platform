<script setup lang="ts">
import { RouterLink } from 'vue-router'
import FeedbackButton from '@/components/FeedbackButton.vue'
import PageHeader from '@/components/PageHeader.vue'

const section = 'grid scroll-mt-24 gap-x-10 gap-y-4 border-b py-10 lg:grid-cols-[13.75rem_minmax(0,1fr)]'
const h2 = 'text-xl font-semibold'
const lead = 'max-w-3xl text-[17px]'
</script>

<template>
  <div class="pb-16">
    <PageHeader title="A monthly read of the records for Australia’s threatened species">
      <p class="mt-3 max-w-3xl text-[17px] text-foreground/80">
        Field Ledger turns the Atlas of Living Australia’s records for nationally threatened taxa into a short list of things
        worth a look, each traceable to the records, windows and thresholds behind it.
      </p>
      <template #actions>
        <FeedbackButton label="Send feedback" variant="outline" />
      </template>
    </PageHeader>

    <section :class="section">
      <h2 :class="h2">Who it’s for</h2>
      <p :class="lead">
        Researchers, recovery teams, and agency and NGO ecologists: people who know a species or place well enough to tell
        whether a flag is real. It points you at what to check. It is not a listing assessment and doesn’t replace survey data
        or expert judgement.
      </p>
    </section>

    <section :class="section">
      <h2 :class="h2">What “preview” means</h2>
      <div>
        <p :class="lead">
          Open to anyone, no sign-in. The data is frozen at 30 September 2026, the findings haven’t yet been checked by the
          people who know these species, and the method may change as you correct it.
        </p>
        <details class="disclosure mt-3">
          <summary>More on each</summary>
          <ul class="list-disc space-y-1.5 pb-2 pl-11 text-[15px] text-foreground/80">
            <li><strong class="font-medium">Frozen data.</strong> A single Atlas download to 30 September 2026; the report is for September 2026. Nothing updates while the preview runs.</li>
            <li><strong class="font-medium">Provisional findings.</strong> Treat them as flags to check, not results.</li>
            <li><strong class="font-medium">The method can change.</strong> If a threshold or rule is shown to be wrong, it will be fixed with a new parameters version, and figures may move.</li>
          </ul>
        </details>
      </div>
    </section>

    <section id="feedback" :class="section">
      <h2 :class="h2">Feedback</h2>
      <div>
        <p :class="lead">
          Every finding, species and bioregion has a Comment button, and there’s a general one at the foot of each page. A
          comment tied to a finding is the most useful thing you can send: “this population is still there, surveyed in 2024”
          is worth more than anything else we could add.
        </p>
        <details class="disclosure mt-3">
          <summary>What happens to your comment</summary>
          <ul class="list-disc space-y-1.5 pb-2 pl-11 text-[15px] text-foreground/80">
            <li>
              We store your comment, the kind you chose, the page you were on and what it was about, with the time it was sent.
              To limit how many comments can be sent in an hour, we keep a one-way hash of your network address, never the
              address itself.
            </li>
            <li>
              Your <strong class="font-medium">name, email and affiliation are optional</strong>. They are used only to follow up
              on your comment, are never shown publicly, and are never shared or used for anything else.
            </li>
            <li>
              Comments are sorted into data issues, method issues, missing features and usability. Method issues lead to changes
              in the published parameters; the rest shapes what gets built next.
            </li>
          </ul>
        </details>
      </div>
    </section>

    <section :class="section">
      <h2 :class="h2">What’s next</h2>
      <div>
        <p :class="lead">Your feedback decides the order, and whether each happens at all.</p>
        <ul class="mt-3 max-w-3xl border-t text-[15px]">
          <li class="border-b py-2.5">A monthly refresh from a new Atlas download</li>
          <li class="border-b py-2.5">Saved species and bioregions, with an email when something about them changes</li>
          <li class="border-b py-2.5">More sources than the Atlas, such as state atlases and survey data</li>
        </ul>
      </div>
    </section>

    <section :class="section">
      <h2 :class="h2">Where it came from</h2>
      <div>
        <p :class="lead">
          An Honours research project at the University of Technology Sydney, which built the five calculated findings and
          compared them with an AI analyst given the same data.
        </p>
        <p class="mt-3 text-[15px]"><RouterLink to="/methods#evaluation" class="link">How it was evaluated</RouterLink></p>
      </div>
    </section>

    <p class="flex flex-wrap gap-x-6 gap-y-1 pt-8 text-[15px]">
      <RouterLink to="/methods" class="link">Methods</RouterLink>
      <RouterLink to="/data" class="link">Data and citation</RouterLink>
      <RouterLink to="/how-it-works" class="link">How it works, animated</RouterLink>
    </p>
  </div>
</template>
