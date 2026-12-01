import { reactive } from 'vue'

/** What a comment is about. Empty for general feedback on the site. */
export interface FeedbackContext {
  insight_id?: number
  taxon_concept_id?: string
  region?: string
  /** Shown in the dialog so the reader knows what they are commenting on. */
  subject?: string
}

/** The one feedback dialog, mounted in AppShell; any page opens it with its context. */
export const feedbackState = reactive<{ open: boolean; context: FeedbackContext }>({ open: false, context: {} })

export function openFeedback(context: FeedbackContext = {}) {
  feedbackState.context = context
  feedbackState.open = true
}
