import { describe, expect, it, vi } from 'vitest'
import type { FakeMidiInput } from '../midi-input'

/** A MidiInput with a way to play it: `press`, `release` and `plug` act as a
 * keyboard would, through whatever the adapter listens to. */
export type PlayableMidiInput = Pick<
  FakeMidiInput,
  'supported' | 'start' | 'stop' | 'devices' | 'press' | 'release' | 'plug'
>

/** Behaviour every MidiInput adapter must share; run it in each adapter's
 * tests. `make` returns a supported input with a keyboard plugged in. */
export function midiInputContract(
  name: string,
  make: () => PlayableMidiInput,
) {
  describe(`${name} meets the MidiInput contract`, () => {
    it('passes on keys pressed and released after start', async () => {
      const midi = make()
      const onNote = vi.fn()
      await midi.start(onNote)
      midi.press(60, 90)
      midi.release(60)
      expect(onNote.mock.calls).toEqual([
        [{ type: 'on', pitch: 60, velocity: 90 }],
        [{ type: 'off', pitch: 60, velocity: 0 }],
      ])
    })

    it('passes nothing on after stop', async () => {
      const midi = make()
      const onNote = vi.fn()
      await midi.start(onNote)
      midi.stop()
      midi.press(60)
      expect(onNote).not.toHaveBeenCalled()
    })

    it('sends notes to the latest start only', async () => {
      const midi = make()
      const first = vi.fn()
      const second = vi.fn()
      await midi.start(first)
      await midi.start(second)
      midi.press(64)
      expect(first).not.toHaveBeenCalled()
      expect(second).toHaveBeenCalledTimes(1)
    })

    it('lists keyboards and says when they come and go', async () => {
      const midi = make()
      const onDevices = vi.fn()
      await midi.start(() => {}, onDevices)
      expect(midi.supported).toBe(true)
      expect(midi.devices()).toHaveLength(1)
      midi.plug(false)
      expect(midi.devices()).toEqual([])
      midi.plug(true)
      expect(midi.devices()).toHaveLength(1)
      expect(onDevices).toHaveBeenCalledTimes(2)
    })
  })
}
