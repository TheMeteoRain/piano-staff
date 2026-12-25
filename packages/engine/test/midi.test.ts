import { describe, expect, it } from 'vitest'
import { readMidi, tickClock } from '../src'

// Builds a format-1 file with 480 ticks per quarter from raw track bytes.
function midiFile(...tracks: number[][]): Uint8Array {
  const u32 = (n: number) => [
    (n >>> 24) & 255,
    (n >>> 16) & 255,
    (n >>> 8) & 255,
    n & 255,
  ]
  const bytes = [
    0x4d,
    0x54,
    0x68,
    0x64,
    ...u32(6),
    0,
    1,
    0,
    tracks.length,
    0x01,
    0xe0,
  ]
  for (const t of tracks)
    bytes.push(0x4d, 0x54, 0x72, 0x6b, ...u32(t.length), ...t)
  return Uint8Array.from(bytes)
}
const END = [0x00, 0xff, 0x2f, 0x00]

describe('readMidi', () => {
  it('reads notes with running status and zero-velocity note-offs', () => {
    // C4 on, E4 on (running status), C4 off by velocity 0 after a quarter, E4 off
    const midi = readMidi(
      midiFile([
        0x00,
        0x90,
        60,
        80,
        0x00,
        64,
        70,
        0x83,
        0x60,
        60,
        0,
        0x00,
        0x80,
        64,
        0,
        ...END,
      ]),
    )
    expect(midi.ticksPerQuarter).toBe(480)
    expect(midi.tracks[0]!.notes).toEqual([
      { tick: 0, endTick: 480, pitch: 60, velocity: 80 },
      { tick: 0, endTick: 480, pitch: 64, velocity: 70 },
    ])
  })

  it('reads sustain pedal and tempo', () => {
    // 60 bpm tempo, pedal down, pedal up after a quarter
    const midi = readMidi(
      midiFile([
        0x00,
        0xff,
        0x51,
        0x03,
        0x0f,
        0x42,
        0x40,
        0x00,
        0xb0,
        64,
        127,
        0x83,
        0x60,
        0xb0,
        64,
        0,
        ...END,
      ]),
    )
    expect(midi.tracks[0]!.tempo).toEqual([
      { tick: 0, usPerQuarter: 1_000_000 },
    ])
    expect(midi.tracks[0]!.pedal).toEqual([
      { tick: 0, down: true },
      { tick: 480, down: false },
    ])
  })

  it('rejects files that are not MIDI', () => {
    expect(() => readMidi(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))).toThrow(
      'Not a MIDI file',
    )
  })
})

describe('tickClock', () => {
  it('follows tempo changes', () => {
    // 120 bpm, then 60 bpm from the second quarter
    const ms = tickClock({
      ticksPerQuarter: 480,
      tracks: [
        {
          notes: [],
          pedal: [],
          tempo: [
            { tick: 0, usPerQuarter: 500_000 },
            { tick: 480, usPerQuarter: 1_000_000 },
          ],
        },
      ],
    })
    expect(ms(480)).toBeCloseTo(500)
    expect(ms(960)).toBeCloseTo(1500)
  })
})
