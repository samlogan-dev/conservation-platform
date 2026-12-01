<script setup lang="ts">
import { RouterLink } from 'vue-router'
import FeedbackButton from '@/components/FeedbackButton.vue'
</script>

<template>
  <article class="max-w-3xl">
    <p class="text-sm font-medium text-brand">About</p>
    <h1 class="mt-1 text-3xl font-semibold tracking-tight">A monthly read of the records for Australia’s threatened species</h1>
    <div class="mt-4 space-y-3 text-lg text-muted-foreground">
      <p>
        The Conservation Reporting Platform turns the Atlas of Living Australia’s occurrence records for nationally
        threatened taxa into a short list of things worth a look: species gone quiet, ranges and reporting rates that have
        moved, bioregions where several species moved together, and records that don’t fit. Each one can be traced to the
        records, windows and thresholds behind it.
      </p>
    </div>

    <section class="mt-10">
      <h2 class="text-xl font-semibold">Who it’s for</h2>
      <p class="mt-2">
        Researchers, threatened-species recovery teams, and agency and NGO ecologists: people who know a species or a place
        well enough to tell whether a flag is real. It is meant to point you at what to check, with the method and its limits
        beside every number. It is not a listing assessment, and doesn’t replace survey data or expert judgement.
      </p>
    </section>

    <section class="mt-10">
      <h2 class="text-xl font-semibold">Where it came from</h2>
      <p class="mt-2">
        It started as an Honours research project at the University of Technology Sydney (UTS), which built the five
        calculated insights and compared them with an AI analyst given the same data. The calculated pipeline is what you see
        here;
        <RouterLink to="/methods#evaluation" class="underline">how it was evaluated</RouterLink> is on the Methods page.
      </p>
    </section>

    <section class="mt-10">
      <h2 class="text-xl font-semibold">What “preview” means</h2>
      <ul class="mt-2 list-disc space-y-1.5 pl-5">
        <li>
          <strong>Invite-only.</strong> A small group of researchers is trying it on species and places they know. Its
          findings haven’t yet been checked by the people who know these species, so treat them as provisional.
        </li>
        <li>
          <strong>Frozen data.</strong> The records are a single Atlas download to 30 September 2026, and the report is for
          September 2026. Nothing updates while the preview runs.
        </li>
        <li>
          <strong>The method can change.</strong> If your corrections show a threshold or rule is wrong, it will be fixed, with
          a new parameters version, and figures may move.
        </li>
      </ul>
    </section>

    <section class="mt-10">
      <h2 class="text-xl font-semibold">What’s next</h2>
      <p class="mt-2">Depending on what you tell us, the candidates are:</p>
      <ul class="mt-2 list-disc space-y-1.5 pl-5">
        <li>a monthly refresh from a new Atlas download, so the report is for last month, not a fixed one;</li>
        <li>saved species and bioregions, with an email alert when something about them changes;</li>
        <li>more sources than the Atlas, such as state atlases and other survey data;</li>
        <li>open access, once the method has stood up to review by the people who use it.</li>
      </ul>
      <p class="mt-2">None of it is promised: your feedback decides the order, and whether each happens at all.</p>
    </section>

    <section id="feedback" class="mt-10 scroll-mt-24">
      <h2 class="text-xl font-semibold">Feedback, and what happens to it</h2>
      <div class="mt-2 space-y-3">
        <p>
          Every finding, species and bioregion has a <strong>Comment</strong> button, and there’s a general one in the banner
          and at the foot of each page. Comments tied to a specific finding are the most useful thing you can send: “this
          population is still there, surveyed in 2024” is worth more than anything else we could add.
        </p>
        <ul class="list-disc space-y-1.5 pl-5">
          <li>
            We store your comment, the kind you chose, the page you were on and what it was about (a finding, species or
            bioregion), with the time it was sent. To limit how many comments can be sent in an hour, we also keep a
            one-way hash of your network address, never the address itself.
          </li>
          <li>
            Your <strong>name, email and affiliation are optional</strong>. They are used only to follow up on your comment,
            are never shown publicly, and are never shared or used for anything else.
          </li>
          <li>
            Comments are read and sorted into data issues, method issues, missing features and usability. Method issues lead
            to changes in the published parameters; the rest shapes what gets built next.
          </li>
        </ul>
        <p>Please send everything through the form, so it stays tied to what it’s about.</p>
        <FeedbackButton label="Send feedback" variant="outline" />
      </div>
    </section>

    <section class="mt-10 text-sm text-muted-foreground">
      <p>
        See also: <RouterLink to="/methods" class="underline">Methods</RouterLink> ·
        <RouterLink to="/data" class="underline">Data &amp; citation</RouterLink> ·
        <RouterLink to="/how-it-works" class="underline">How it works</RouterLink>
      </p>
    </section>
  </article>
</template>
