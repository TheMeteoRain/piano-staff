import { reactive } from 'vue'

/** What the learner did since the app opened that leaves nothing behind to
 * tell it by, for First steps: went through the settings, had a MIDI
 * keyboard connected. */
export const tried = reactive(new Set<'settings' | 'midi'>())
