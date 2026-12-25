import { describe, expect, it } from 'vitest'
import {
  TICKS,
  addNote,
  addedNotes,
  midiOf,
  playedEvents,
  quantise,
  readMusicXml,
  splitHands,
  startCaret,
  voiceIndex,
  writeMusicXml,
  writePlayed,
  type EditScore,
  type PlayedNote,
} from '../src/score-edit'

const Q = TICKS
const E = TICKS / 2
const S = TICKS / 4

/** A one-part score of empty 4/4 (or other) measures on one or two
 * staves. */
function empty(count = 2, { staves = 2, beats = 4 } = {}): EditScore {
  const bar = beats * 2
  const rest = (staff: number) =>
    `<note><rest measure="yes"/><duration>${bar}</duration><voice>${staff === 1 ? 1 : 5}</voice>${staves > 1 ? `<staff>${staff}</staff>` : ''}</note>`
  const fill =
    rest(1) + (staves > 1 ? `<backup><duration>${bar}</duration></backup>${rest(2)}` : '')
  const measures = Array.from(
    { length: count },
    (_, i) =>
      `<measure number="${i + 1}">${
        i === 0
          ? `<attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>${beats}</beats><beat-type>4</beat-type></time>${staves > 1 ? `<staves>${staves}</staves>` : ''}<clef number="1"><sign>G</sign><line>2</line></clef>${staves > 1 ? '<clef number="2"><sign>F</sign><line>4</line></clef>' : ''}</attributes>`
          : ''
      }${fill}</measure>`,
  )
  return readMusicXml(
    `<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${measures.join('')}</part></score-partwise>`,
  )
}

/** A staff's events in a measure as "C5:quarter" / "rest:half", ties as
 * "~". */
function staffOf(score: EditScore, measure: number, staff: number) {
  const m = score.parts[0]!.measures[measure]!
  const v = m.voices[voiceIndex(m, staff, 1)]!
  return v.events.map((e) => {
    const what = e.notes.some((n) => n.pitch)
      ? e.notes
          .map((n) => `${n.pitch!.step}${n.pitch!.alter === 1 ? '#' : ''}${n.pitch!.octave}`)
          .join('+')
      : 'rest'
    const tie = e.notes.some((n) => n.tieStart) ? '~' : ''
    return `${what}:${e.length.type ?? 'bar'}${e.length.dots ? '.' : ''}${tie}`
  })
}

const N = (midi: number, on: number, off: number): PlayedNote => ({ midi, on, off })

describe('quantise', () => {
  it('snaps starts and ends to the grid', () => {
    expect(quantise([N(60, 30, E - 50), N(62, E + 100, Q + 10)], 'eighth')).toEqual([
      N(60, 0, E),
      N(62, E, Q),
    ])
  })
  it('keeps every note at least one step long', () => {
    expect(quantise([N(60, 10, 40)], '16th')).toEqual([N(60, 0, S)])
  })
  it('starts a note played in the count-in with the recording, and drops one let go before it', () => {
    expect(quantise([N(60, -300, -10), N(62, -100, E)], 'eighth')).toEqual([N(62, 0, E)])
  })
  it('snaps to eighth-note triplets', () => {
    const t = TICKS / 3
    expect(quantise([N(60, t + 20, 2 * t - 30)], 'triplets')).toEqual([N(60, t, 2 * t)])
  })
})

describe('splitHands', () => {
  it('puts keys below the split point on the lower staff', () => {
    const { upper, lower } = splitHands([N(60, 0, Q), N(59, 0, Q), N(48, Q, 2 * Q)])
    expect(upper.map((n) => n.midi)).toEqual([60])
    expect(lower.map((n) => n.midi)).toEqual([59, 48])
    expect(splitHands([N(60, 0, Q)], 62).lower).toHaveLength(1)
  })
})

describe('playedEvents', () => {
  it('makes chords of notes starting together and fills rests', () => {
    expect(playedEvents([N(64, Q, 2 * Q), N(60, Q, 3 * Q)], 4 * Q)).toEqual([
      { start: 0, ticks: Q, midi: [] },
      { start: Q, ticks: 2 * Q, midi: [60, 64] },
      { start: 3 * Q, ticks: Q, midi: [] },
    ])
  })
  it('ends a held note where the next one starts', () => {
    expect(playedEvents([N(60, 0, 2 * Q), N(62, Q, 2 * Q)], 2 * Q)).toEqual([
      { start: 0, ticks: Q, midi: [60] },
      { start: Q, ticks: Q, midi: [62] },
    ])
  })
})

describe('writePlayed', () => {
  it('writes both hands from the caret, split at middle C', () => {
    const played = [
      N(72, 10, Q - 40),
      N(76, Q + 30, 2 * Q),
      N(79, 2 * Q, 4 * Q - 20),
      N(48, 0, 2 * Q),
      N(43, 2 * Q, 4 * Q),
    ]
    const { score, caret } = writePlayed(empty(), startCaret(), played, { snap: 'eighth' })
    expect(staffOf(score, 0, 1)).toEqual(['C5:quarter', 'E5:quarter', 'G5:half'])
    expect(staffOf(score, 0, 2)).toEqual(['C3:half', 'G2:half'])
    expect(caret).toMatchObject({ measure: 1, tick: 0, staff: 1 })
  })

  it('ties a note across the barline and fills the rest of the measure', () => {
    const played = [N(67, 3 * Q, 5 * Q)]
    const { score } = writePlayed(empty(), startCaret(), played, { snap: '16th' })
    expect(staffOf(score, 0, 1)).toEqual(['rest:half', 'rest:quarter', 'G4:quarter~'])
    expect(staffOf(score, 1, 1)).toEqual(['G4:quarter', 'rest:quarter', 'rest:half'])
    // the lower staff had nothing played: rests over the same stretch
    expect(staffOf(score, 0, 2)).toEqual(['rest:bar'])
  })

  it('writes over what was there from the caret, leaving the rest', () => {
    let s = empty(1, { staves: 1 })
    const p = { step: 'D', octave: 5 } as const
    for (let i = 0; i < 4; i++)
      s = addNote(s, { ...startCaret(), tick: i * Q }, [p], { type: 'quarter', dots: 0 }).score
    const caret = { ...startCaret(), tick: Q }
    const { score } = writePlayed(s, caret, [N(60, 0, E), N(62, E, Q)], { snap: 'eighth' })
    expect(staffOf(score, 0, 1)).toEqual(['D5:quarter', 'C4:eighth', 'D4:eighth', 'D5:quarter', 'D5:quarter'])
  })

  it('writes nothing when nothing was played', () => {
    const s = empty()
    expect(writePlayed(s, startCaret(), [], { snap: 'eighth' }).score).toBe(s)
  })

  it('names the notes it added', () => {
    const before = empty()
    const { score } = writePlayed(before, startCaret(), [N(60, 0, Q), N(64, 0, Q)], {
      snap: 'eighth',
    })
    const ids = addedNotes(before, score)
    expect(ids).toHaveLength(2)
    const m = score.parts[0]!.measures[0]!
    const notes = m.voices.flatMap((v) => v.events.flatMap((e) => e.notes))
    expect(ids.map((id) => midiOf(notes.find((n) => n.id === id)!.pitch!))).toEqual([60, 64])
  })

  it('round-trips through the MusicXML writer and reader', () => {
    const played = [N(72, 0, E), N(74, E, Q), N(61, Q, 3 * Q), N(76, 3 * Q, 6 * Q)]
    for (const snap of ['eighth', '16th', 'triplets'] as const) {
      const { score } = writePlayed(empty(), startCaret(), played, { snap })
      const xml = writeMusicXml(score)
      const again = readMusicXml(xml)
      expect(writeMusicXml(again)).toBe(xml)
      for (const m of [0, 1])
        for (const st of [1, 2]) expect(staffOf(again, m, st)).toEqual(staffOf(score, m, st))
    }
  })
})
