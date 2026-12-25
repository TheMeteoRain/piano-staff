import {
  Application,
  type SystemAppearanceChangedEventData,
} from '@nativescript/core'
import { computed, ref } from 'nativescript-vue'
import { usePreference } from './preferences'

// Light or dark as the app shows it now (the device's, or the theme chosen
// in Settings). It cannot be read before the app's window exists, so it is
// read again when the app starts and resumes, and follows each change.
const appearance = ref<'light' | 'dark'>()
function readAppearance() {
  try {
    appearance.value = Application.systemAppearance() ?? undefined
  } catch {
    // no window yet: the launch event reads it again
  }
}
Application.on(Application.launchEvent, readAppearance)
Application.on(Application.resumeEvent, readAppearance)
Application.on(
  Application.systemAppearanceChangedEvent,
  (e: SystemAppearanceChangedEventData) => (appearance.value = e.newValue),
)

/** How notation is drawn now: on white paper (DESIGN.md, The White Paper
 * Rule), or in the dark theme's colours with Match theme in dark mode.
 * `paperClass` goes on the notation surface; `dark` picks the images;
 * `themeDark` says whether the app shows dark, and `whitePaper` is the
 * setting. */
export function useNotationPaper() {
  if (!appearance.value) readAppearance()
  const whitePaper = usePreference('whitePaper')
  const dark = computed(() => !whitePaper.value && appearance.value === 'dark')
  return {
    dark,
    paperClass: computed(() => (dark.value ? '' : 'paper')),
    themeDark: computed(() => appearance.value === 'dark'),
    whitePaper,
  }
}
