import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { MidiNoteEvent } from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { usePreference } from './preferences'
import { tried } from './tried'

export type MidiKeyboard = ReturnType<typeof useMidiKeyboard>

/**
 * The MIDI keyboard, through the MidiInput port: its notes
 * go to `onNote`, `names` are the keyboards there now, `connected` says
 * whether there is one, and `disconnected` whether one that was connected
 * during this visit has gone away. Where the platform has no MIDI
 * (`supported` false), "Use a MIDI keyboard" is off in Settings, or access
 * is `refused`, nothing is ever connected or reported; `ask` asks for access
 * again.
 */
export function useMidiKeyboard(onNote: (event: MidiNoteEvent) => void) {
  const { midi } = useAdapters()
  const wanted = usePreference('useMidi')
  const names = ref<string[]>([])
  const seen = ref(false)
  const refused = ref(false)
  /** the browser's question may be open */
  const asking = ref(false)
  let left = false

  function check() {
    names.value = midi.devices()
    if (!names.value.length) return
    seen.value = true
    tried.add('midi')
  }
  async function ask() {
    if (!midi.supported || asking.value) return
    asking.value = true
    try {
      await midi.start(onNote, check)
      refused.value = false
    } catch (error) {
      refused.value = ['NotAllowedError', 'SecurityError'].includes((error as Error).name)
      if (!refused.value) console.warn('Could not listen to MIDI keyboards', error)
    }
    asking.value = false
    if (left || !wanted.value) stop()
    else if (!refused.value) check()
  }
  function stop() {
    midi.stop()
    names.value = []
    seen.value = false
    refused.value = false
  }

  onMounted(() => wanted.value && void ask())
  watch(wanted, (on) => (on ? void ask() : stop()))
  onBeforeUnmount(() => {
    left = true
    midi.stop()
  })

  return {
    supported: midi.supported,
    names,
    connected: computed(() => names.value.length > 0),
    disconnected: computed(() => seen.value && !names.value.length),
    refused,
    asking,
    ask,
    check,
  }
}
