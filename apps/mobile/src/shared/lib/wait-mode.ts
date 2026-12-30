import { computed } from 'nativescript-vue'
import { useAdapters } from '../adapters'
import { usePreference } from './preferences'

/** Wait mode's switch, one for every score. It takes a MIDI keyboard, so
 * turning it on turns on "Use a MIDI keyboard" too, and without that it is
 * off. */
export function useWaitMode() {
  const { midi } = useAdapters()
  const on = usePreference('waitMode')
  const useMidi = usePreference('useMidi')
  return computed({
    get: () => midi.supported && useMidi.value && on.value,
    set: (now: boolean) => {
      on.value = now
      if (now) useMidi.value = true
    },
  })
}
