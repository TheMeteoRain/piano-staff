import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { MidiNoteEvent } from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { tried } from './tried'

/**
 * The MIDI keyboard, through the MidiInput port: its notes
 * go to `onNote`, `connected` says whether a keyboard is there now, and
 * `disconnected` whether one that was connected during this visit has gone
 * away. Where the platform has no MIDI, "Use a MIDI keyboard" is off in
 * Settings (`supported` false), or access is refused, nothing is ever
 * connected or reported.
 */
export function useMidiKeyboard(onNote: (event: MidiNoteEvent) => void) {
  const { midi, preferences } = useAdapters()
  const supported = midi.supported && preferences.get('useMidi')
  const connected = ref(false)
  const disconnected = ref(false)
  let seen = false

  function check() {
    connected.value = midi.devices().length > 0
    seen ||= connected.value
    if (seen) tried.add('midi')
    disconnected.value = seen && !connected.value
  }

  onMounted(async () => {
    if (!supported) return
    try {
      await midi.start(onNote, check)
    } catch {
      return
    }
    check()
  })
  onBeforeUnmount(() => midi.stop())

  return { supported, connected, disconnected, check }
}
