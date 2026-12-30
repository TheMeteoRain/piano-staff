import { describe, expect, it } from 'vitest'
import {
  fallingNotes,
  fallingRange,
  keyColumn,
  laneNotes,
  litKeys,
  notesBetween,
  type PlaybackNote,
} from '../src'

const note = (
  timeMs: number,
  pitch: number,
  part: PlaybackNote['part'] = 'rh',
  durationMs = 500,
): PlaybackNote => ({
  timeMs,
  durationMs,
  keyMs: durationMs,
  pitch,
  velocity: 80,
  part,
})

describe('falling notes', () => {
  it('rounds the keyboard out to whole octaves, at least two', () => {
    expect(fallingRange([note(0, 62), note(0, 79)])).toMatchObject({
      from: 'C4',
      to: 'C6',
    })
    expect(fallingRange([note(0, 40), note(0, 86)])).toMatchObject({
      from: 'C2',
      to: 'C7',
    })
  })

  it('widens to every note of the piece, up to the 88 keys', () => {
    // Clair de lune: E♭1 to C♯7
    const piece = [27, 34, 40, 52, 61, 73, 85, 92, 97].map((p) => note(0, p))
    expect(fallingRange(piece)).toMatchObject({ from: 'C1', to: 'C8' })
    expect(fallingRange([note(0, 21), note(0, 108)])).toMatchObject({
      from: 'A0',
      to: 'C8',
      octaves: 7,
    })
    expect(fallingRange([note(0, 24), note(0, 108)])).toMatchObject({
      octaves: 7,
    })
  })

  it('keeps the octaves with the most notes on an upright phone', () => {
    const piece = [27, 34, 40, 52, 61, 73, 85, 92, 97].map((p) => note(0, p))
    for (let i = 0; i < 10; i++)
      piece.push(note(0, 49), note(0, 68), note(0, 87))
    expect(fallingRange(piece, 4)).toMatchObject({
      from: 'C3',
      to: 'C7',
      octaves: 7,
    })
    // a piece that fits keeps its own range
    expect(fallingRange([note(0, 62), note(0, 79)], 4)).toMatchObject({
      from: 'C4',
      to: 'C6',
      octaves: 2,
    })
  })

  it('lets a single-staff melody fall in the right hand', () => {
    const melody = [note(0, 60, 'other'), note(500, 62, 'other')]
    expect(fallingNotes(melody, ['other']).map((n) => n.part)).toEqual([
      'rh',
      'rh',
    ])
    // a song: the voice never falls
    const song = [note(0, 72, 'other'), note(0, 60, 'rh'), note(0, 48, 'lh')]
    expect(
      fallingNotes(song, ['other', 'rh', 'lh']).map((n) => n.pitch),
    ).toEqual([60, 48])
  })

  it('puts a black key over the boundary after the white key below it', () => {
    // C4–C5: eight white keys
    const cSharp = keyColumn(61, 60, 72)
    expect(cSharp.black).toBe(true)
    expect(cSharp.left + cSharp.width / 2).toBeCloseTo(1 / 8)
    expect(keyColumn(62, 60, 72)).toEqual({
      left: 1 / 8,
      width: 1 / 8,
      black: false,
    })
  })

  it('finds the notes sounding in a window, long ones included', () => {
    const notes = [note(0, 60, 'rh', 3000), note(1000, 62), note(2500, 64)]
    expect(notesBetween(notes, 2000, 2400, 3000).map((n) => n.pitch)).toEqual([
      60,
    ])
    expect(notesBetween(notes, 900, 2600, 3000)).toHaveLength(3)
  })

  it('keeps the rest of a held note when a lead-in empties the lane', () => {
    const notes = [note(0, 60, 'rh', 900), note(500, 48, 'lh', 2000), note(1500, 64)]
    const lane = laneNotes(notes, -1000, 5000, 2000, 1000)
    expect(lane.map((n) => [n.pitch, n.timeMs, n.keyMs])).toEqual([
      [48, 1000, 1500],
      [64, 1500, 500],
    ])
    expect(laneNotes(notes, -1000, 5000, 2000)).toEqual(notes)
  })

  it('lights the keys that sound, by hand, and none of a muted hand', () => {
    const notes = [note(0, 60, 'rh'), note(0, 48, 'lh'), note(0, 67, 'other')]
    expect(litKeys(notes, 100, 500, { rh: false, lh: false })).toEqual({
      C4: 'lit-right',
      C3: 'lit-left',
    })
    expect(litKeys(notes, 100, 500, { rh: false, lh: true })).toEqual({
      C4: 'lit-right',
    })
  })
})
