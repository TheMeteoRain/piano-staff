import type { MidiInput, MidiNoteEvent } from '@piano-staff/core'

/** Web MIDI. Any keyboard the OS sees (USB or Bluetooth) is an input. Not
 * available in Safari or any iOS browser. */
export function webMidiInput(): MidiInput {
  const supported =
    typeof navigator !== 'undefined' &&
    typeof navigator.requestMIDIAccess === 'function'
  let access: MIDIAccess | undefined
  let listener: ((event: MidiNoteEvent) => void) | undefined
  let devicesChanged: (() => void) | undefined
  const bound = new Set<MIDIInput>()

  const onMessage = (e: MIDIMessageEvent) => {
    const [status = 0, pitch = 0, velocity = 0] = e.data ?? []
    const kind = status & 0xf0
    if (kind === 0x90 && velocity > 0)
      listener?.({ type: 'on', pitch, velocity })
    else if (kind === 0x80 || kind === 0x90)
      listener?.({ type: 'off', pitch, velocity: 0 })
  }
  // also runs on statechange, so a keyboard switched on later is picked up
  const bindInputs = () => {
    access?.inputs.forEach((input) => {
      if (bound.has(input)) return
      input.addEventListener('midimessage', onMessage)
      bound.add(input)
    })
  }

  return {
    supported,
    async start(onNote, onDevices) {
      listener = onNote
      devicesChanged = onDevices
      if (!supported) return
      access ??= await navigator.requestMIDIAccess({ sysex: false })
      access.onstatechange = () => {
        bindInputs()
        devicesChanged?.()
      }
      bindInputs()
    },
    stop() {
      listener = undefined
      devicesChanged = undefined
    },
    devices() {
      const names: string[] = []
      access?.inputs.forEach((input) => {
        if (input.state !== 'disconnected')
          names.push(input.name ?? 'MIDI keyboard')
      })
      return names
    },
  }
}
