import type { MidiInput, MidiNoteEvent } from '@piano-staff/core'

export interface FakeMidiInput extends MidiInput {
  /** Plays a key as if on a connected keyboard. */
  press(pitch: number, velocity?: number): void
  release(pitch: number): void
  /** Connects or disconnects the fake keyboard. */
  plug(connected: boolean): void
}

export function fakeMidiInput(supported = true): FakeMidiInput {
  let listener: ((event: MidiNoteEvent) => void) | undefined
  let devicesChanged: (() => void) | undefined
  let connected = supported
  return {
    supported,
    async start(onNote, onDevices) {
      listener = onNote
      devicesChanged = onDevices
    },
    stop() {
      listener = undefined
      devicesChanged = undefined
    },
    devices: () => (connected ? ['Fake keyboard'] : []),
    plug(on) {
      connected = supported && on
      devicesChanged?.()
    },
    press: (pitch, velocity = 80) =>
      listener?.({ type: 'on', pitch, velocity }),
    release: (pitch) => listener?.({ type: 'off', pitch, velocity: 0 }),
  }
}
