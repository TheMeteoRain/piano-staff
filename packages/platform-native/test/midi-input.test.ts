import { expect, it, vi } from 'vitest'
import {
  midiInputContract,
  type PlayableMidiInput,
} from '@piano-staff/platform-fake'
import {
  nativeMidiInput,
  noteReader,
  type MidiKeyboards,
} from '../src/midi-input'

vi.mock('@nativescript/core', () => ({ Utils: {} }))

/** The system's MIDI keyboards, with one plugged in; `send` sends bytes as
 * it would. */
function fakeKeyboards() {
  let names = ['Digital Piano']
  let read: ((bytes: number[]) => void) | undefined
  let changed: (() => void) | undefined
  const keyboards: MidiKeyboards = {
    supported: true,
    open(reader, onChange) {
      read = reader()
      changed = onChange
    },
    names: () => names,
  }
  return {
    keyboards,
    send: (...bytes: number[]) => read?.(bytes),
    plug(on: boolean) {
      names = on ? ['Digital Piano'] : []
      changed?.()
    },
  }
}

midiInputContract('nativeMidiInput', (): PlayableMidiInput => {
  const { keyboards, send, plug } = fakeKeyboards()
  const midi = nativeMidiInput(keyboards)
  return {
    supported: midi.supported,
    start: midi.start,
    stop: midi.stop,
    devices: midi.devices,
    press: (pitch, velocity = 80) => send(0x90, pitch, velocity),
    release: (pitch) => send(0x80, pitch, 64),
    plug,
  }
})

it('opens the keyboards once however often it starts', async () => {
  const { keyboards } = fakeKeyboards()
  const open = vi.spyOn(keyboards, 'open')
  const midi = nativeMidiInput(keyboards)
  expect(midi.devices()).toEqual([])
  await midi.start(() => {})
  midi.stop()
  await midi.start(() => {})
  expect(open).toHaveBeenCalledTimes(1)
})

it('is quiet where the system has no MIDI', async () => {
  const { keyboards } = fakeKeyboards()
  const midi = nativeMidiInput({ ...keyboards, supported: false })
  await midi.start(() => {})
  expect(midi.devices()).toEqual([])
})

const read = (...chunks: number[][]) => {
  const notes: string[] = []
  const reader = noteReader((e) => notes.push(`${e.type} ${e.pitch}`))
  for (const chunk of chunks) reader(chunk)
  return notes
}

it.each([
  ['several messages in one chunk', [[0x90, 60, 80, 0x90, 64, 80]], ['on 60', 'on 64']],
  ['a message split over chunks', [[0x90, 60], [80]], ['on 60']],
  ['a repeated status left out', [[0x90, 60, 80, 64, 80, 60, 0]], ['on 60', 'on 64', 'off 60']],
  ['a clock byte inside a message', [[0x90, 60, 0xf8, 80]], ['on 60']],
  ['pedal, bend and system messages', [[0xb0, 64, 127, 0xe0, 0, 64, 0xf0, 1, 2, 0xf7, 0x91, 60, 80]], ['on 60']],
  ['signed bytes, as Java has them', [[0x90 - 256, 60, 80]], ['on 60']],
])('reads %s', (_, chunks, notes) => {
  expect(read(...chunks)).toEqual(notes)
})
