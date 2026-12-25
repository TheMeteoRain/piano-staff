import { expect, it, vi } from 'vitest'
import {
  midiInputContract,
  type PlayableMidiInput,
} from '@piano-staff/platform-fake'
import { tauriMidiInput, type TauriBridge } from '../src'

/** Tauri's event API over in-memory handlers, with the Rust bridge's
 * `midi_devices` command; `emit` sends an event as the bridge would. */
function fakeBridge(devices: string[]) {
  const handlers = new Map<string, (event: { payload: unknown }) => void>()
  const bridge: TauriBridge = {
    core: { invoke: async <T>() => devices as T },
    event: {
      listen: async (event, handler) => {
        handlers.set(event, handler as (event: { payload: unknown }) => void)
        return () => handlers.delete(event)
      },
    },
  }
  const emit = (event: string, payload: unknown) =>
    handlers.get(event)?.({ payload })
  return { bridge, emit, handlers }
}

midiInputContract('tauriMidiInput', (): PlayableMidiInput => {
  const { bridge, emit } = fakeBridge(['Digital Piano'])
  const midi = tauriMidiInput(bridge)
  return {
    supported: midi.supported,
    start: midi.start,
    stop: midi.stop,
    devices: midi.devices,
    press: (pitch, velocity = 80) =>
      emit('midi-message', { type: 'on', pitch, velocity, time: 0 }),
    release: (pitch) =>
      emit('midi-message', { type: 'off', pitch, velocity: 64, time: 0 }),
    plug: (on) => emit('midi-devices', on ? ['Digital Piano'] : []),
  }
})

it('is unsupported outside the desktop app', async () => {
  const midi = tauriMidiInput(undefined)
  expect(midi.supported).toBe(false)
  await midi.start(() => {})
  expect(midi.devices()).toEqual([])
})

it('subscribes once however often it starts, and ignores the pedal', async () => {
  const { bridge, emit } = fakeBridge([])
  const listen = vi.spyOn(bridge.event, 'listen')
  const midi = tauriMidiInput(bridge)
  const onNote = vi.fn()
  await midi.start(() => {})
  await midi.start(onNote)
  expect(listen).toHaveBeenCalledTimes(2)
  emit('midi-message', { type: 'sustain', value: 127, time: 0 })
  expect(onNote).not.toHaveBeenCalled()
})
