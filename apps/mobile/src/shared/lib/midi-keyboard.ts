import { computed, onMounted, onUnmounted, ref, watch } from 'nativescript-vue'
import type { MidiNoteEvent } from '@piano-staff/core'
import { useAdapters } from '../adapters'
import { tried } from './first-steps'
import { usePreference } from './preferences'

// the page that listens now: a page left behind closes only after the next
// one has opened, and must not silence it
let listening: symbol | undefined

/**
 * MIDI keyboards, through the MidiInput port, while the page is open: their
 * notes go to `onNote`, `names` are the ones connected now (`name` the first
 * of them), and `disconnected` says whether one that was connected during
 * this visit has gone away. Where the phone has no MIDI (`supported` false),
 * "Use a MIDI keyboard" is off in Settings, or the page takes no notes (no
 * `onNote`), nothing is ever connected or reported.
 */
export function useMidiKeyboard(onNote?: (event: MidiNoteEvent) => void) {
  const { midi } = useAdapters()
  const wanted = usePreference('useMidi')
  const names = ref<string[]>([])
  const seen = ref(false)
  const page = Symbol()

  function check() {
    names.value = midi.devices()
    if (!names.value.length) return
    seen.value = true
    tried.add('midi')
  }
  async function start() {
    if (!onNote || !midi.supported) return
    listening = page
    try {
      await midi.start(onNote, check)
      check()
    } catch (error) {
      console.warn('Could not listen to MIDI keyboards', error)
    }
  }
  function stop() {
    if (listening === page) midi.stop()
    names.value = []
    seen.value = false
  }
  /** Listens again after a page over this one took the notes. */
  const resume = () => wanted.value && void start()
  onMounted(resume)
  watch(wanted, (on) => (on ? void start() : stop()))
  onUnmounted(stop)

  return {
    supported: midi.supported,
    wanted,
    names,
    name: computed(() => names.value[0]),
    disconnected: computed(() => seen.value && !names.value.length),
    check,
    resume,
  }
}
