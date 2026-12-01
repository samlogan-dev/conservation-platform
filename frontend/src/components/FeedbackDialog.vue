<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { DialogClose, DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui'
import { CheckCircle2, X } from 'lucide-vue-next'
import { portalApi, type FeedbackKind } from '@/apis/portal'
import { feedbackState } from '@/lib/feedback'

/**
 * The feedback form: the site's only write path. One instance lives in AppShell; pages open it
 * through openFeedback() with the insight, taxon or bioregion the comment is about.
 */
const route = useRoute()

const KINDS: { value: FeedbackKind; label: string; hint: string }[] = [
  { value: 'wrong', label: 'Something’s wrong', hint: 'A flag, figure or record that doesn’t match what you know' },
  { value: 'missing', label: 'Something’s missing', hint: 'A species, record, caveat or measure we should include' },
  { value: 'useful', label: 'This is useful', hint: 'Tell us what for: it decides what we build next' },
  { value: 'other', label: 'Other', hint: 'Anything else' },
]
const MAX = 5000

const form = reactive({ kind: 'other' as FeedbackKind, comment: '' })
// Kept for the session (in memory only) so a second comment doesn't mean retyping them.
const contact = reactive({ name: '', email: '', affiliation: '' })
const state = ref<'editing' | 'sending' | 'sent'>('editing')
const error = ref<string | null>(null)

const context = computed(() => feedbackState.context)
const specific = computed(() => !!(context.value.insight_id || context.value.taxon_concept_id || context.value.region))

watch(
  () => feedbackState.open,
  (open) => {
    if (!open) return
    form.kind = specific.value ? 'wrong' : 'other'
    form.comment = ''
    state.value = 'editing'
    error.value = null
  },
)

const trimmed = computed(() => form.comment.trim())
const canSend = computed(() => trimmed.value.length > 0 && trimmed.value.length <= MAX && state.value === 'editing')

async function submit() {
  if (!canSend.value) {
    error.value = trimmed.value ? `Please keep your comment under ${MAX.toLocaleString('en-AU')} characters.` : 'Please write a comment first.'
    return
  }
  state.value = 'sending'
  error.value = null
  const optional = (v: string) => v.trim() || undefined
  try {
    await portalApi.feedback({
      kind: form.kind,
      comment: trimmed.value,
      page: route.fullPath.slice(0, 500),
      insight_id: context.value.insight_id,
      taxon_concept_id: context.value.taxon_concept_id,
      region: context.value.region,
      name: optional(contact.name),
      email: optional(contact.email),
      affiliation: optional(contact.affiliation),
    })
    state.value = 'sent'
  } catch (e: any) {
    state.value = 'editing'
    const status = e?.response?.status
    const message = e?.response?.data?.error
    error.value =
      status === 429
        ? 'You’ve sent several comments in a short time. Please wait a few minutes and try again; your text is still here.'
        : status === 400
          ? `That couldn’t be saved: ${message ?? 'please check the form'}.`
          : 'That couldn’t be sent just now. Please try again in a moment; your text is still here.'
  }
}

function another() {
  form.comment = ''
  state.value = 'editing'
}

const field = 'w-full rounded-md border bg-background px-3 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-brand'
</script>

<template>
  <DialogRoot v-model:open="feedbackState.open">
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-50 bg-black/40 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
      <DialogContent
        class="fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border bg-background p-5 text-foreground shadow-xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0"
      >
        <DialogClose class="absolute top-3 right-3 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Close">
          <X class="size-4" />
        </DialogClose>

        <template v-if="state === 'sent'">
          <div class="py-4 text-center">
            <CheckCircle2 class="mx-auto size-8 text-good" aria-hidden="true" />
            <DialogTitle class="mt-2 text-lg font-semibold">Thank you</DialogTitle>
            <DialogDescription class="mt-1 text-sm text-muted-foreground">
              Your comment is saved. We read every one, and corrections from people who know the species and places are
              what improve the method most.
            </DialogDescription>
            <div class="mt-5 flex justify-center gap-2">
              <button class="rounded-md border px-3 py-1 text-sm hover:bg-muted" @click="another">Add another comment</button>
              <DialogClose class="btn">Close</DialogClose>
            </div>
          </div>
        </template>

        <form v-else class="space-y-4" novalidate @submit.prevent="submit">
          <div class="pr-6">
            <DialogTitle class="text-lg font-semibold">
              {{ specific ? 'Comment on this' : 'Tell us what you think' }}
            </DialogTitle>
            <DialogDescription class="mt-0.5 text-sm text-muted-foreground">
              <template v-if="context.subject">About: <span class="text-foreground">{{ context.subject }}</span>. </template>
              What’s wrong, missing or useful? Specifics help most: a record, a place, a reason.
            </DialogDescription>
          </div>

          <fieldset>
            <legend class="mb-1.5 text-sm font-medium">Kind of comment</legend>
            <div class="grid gap-1.5 sm:grid-cols-2">
              <label
                v-for="k in KINDS"
                :key="k.value"
                class="flex cursor-pointer gap-2 rounded-md border p-2 text-sm has-[:checked]:border-brand has-[:checked]:bg-good-soft/60 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand"
              >
                <input v-model="form.kind" type="radio" name="feedback-kind" :value="k.value" class="mt-0.5 accent-[var(--brand)]" />
                <span>
                  <span class="block font-medium">{{ k.label }}</span>
                  <span class="block text-xs text-muted-foreground">{{ k.hint }}</span>
                </span>
              </label>
            </div>
          </fieldset>

          <div>
            <label for="feedback-comment" class="mb-1 block text-sm font-medium">Comment</label>
            <textarea
              id="feedback-comment"
              v-model="form.comment"
              rows="5"
              :maxlength="MAX"
              required
              :class="field"
              placeholder="e.g. This population was surveyed in 2024 and is still present: the survey data isn’t on the Atlas yet."
            />
            <p class="mt-0.5 text-right text-xs text-muted-foreground">{{ form.comment.length.toLocaleString('en-AU') }} / {{ MAX.toLocaleString('en-AU') }}</p>
          </div>

          <details class="rounded-md border p-3 text-sm" :open="!!(contact.name || contact.email || contact.affiliation)">
            <summary class="cursor-pointer font-medium">Your details (optional)</summary>
            <p class="mt-1 text-xs text-muted-foreground">
              Only so we can follow up on your comment. Never shown publicly or shared.
              <RouterLink to="/about#feedback" class="underline" @click="feedbackState.open = false">How feedback is used</RouterLink>.
            </p>
            <div class="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label for="feedback-name" class="mb-1 block text-xs text-muted-foreground">Name</label>
                <input id="feedback-name" v-model="contact.name" autocomplete="name" maxlength="200" :class="field" />
              </div>
              <div>
                <label for="feedback-email" class="mb-1 block text-xs text-muted-foreground">Email</label>
                <input id="feedback-email" v-model="contact.email" type="email" autocomplete="email" maxlength="320" :class="field" />
              </div>
              <div class="sm:col-span-2">
                <label for="feedback-affiliation" class="mb-1 block text-xs text-muted-foreground">Affiliation</label>
                <input
                  id="feedback-affiliation"
                  v-model="contact.affiliation"
                  autocomplete="organization"
                  maxlength="300"
                  placeholder="e.g. a university, agency, recovery team or NGO"
                  :class="field"
                />
              </div>
            </div>
          </details>

          <p v-if="error" role="alert" class="rounded-md bg-alert-soft px-3 py-2 text-sm text-alert">{{ error }}</p>

          <div class="flex items-center justify-end gap-2">
            <DialogClose type="button" class="rounded-md border px-3 py-1 text-sm hover:bg-muted">Cancel</DialogClose>
            <button type="submit" class="btn" :disabled="state === 'sending'">
              {{ state === 'sending' ? 'Sending…' : 'Send comment' }}
            </button>
          </div>
        </form>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
