import { reactive, ref } from 'nativescript-vue'
import type { FirstStepGroup } from '@piano-staff/core'

/** What the learner did since the app opened that leaves nothing behind to
 * tell it by, for First steps: went through the settings, had a MIDI
 * keyboard connected. */
export const tried = reactive(new Set<'settings' | 'midi'>())

/** The group *See steps* asked Profile to open, until it has. */
export const askedSteps = ref<FirstStepGroup['id']>()
/** Profile is the page on top in the Library's tab. */
export const profileShown = ref(false)
