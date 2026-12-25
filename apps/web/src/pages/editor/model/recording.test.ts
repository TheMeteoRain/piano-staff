import { describe, expect, it } from 'vitest'
import type { PlaybackScore } from '@piano-staff/core'
import { TICKS, newScoreXml, readMusicXml, startCaret } from '@piano-staff/core/score-edit'
import { ticksFrom } from './recording'

const score = readMusicXml(
  newScoreXml({
    title: 'T',
    composer: '',
    fifths: 0,
    mode: 'major',
    beats: 3,
    beatType: 4,
    tempo: 100,
    staves: 2,
    pickup: false,
  }),
)
const ids = score.parts[0]!.measures.map((m) => m.id)
// 3/4 at 100: 1800 ms a measure
const playback: PlaybackScore = {
  notes: [],
  beats: [],
  measures: ids.map((id, i) => ({ index: i + 1, id, label: String(i + 1), startMs: i * 1800 })),
  durationMs: ids.length * 1800,
}

describe('ticksFrom', () => {
  it('counts the player’s time in ticks from the caret, across measures', () => {
    const caret = { ...startCaret(), measure: 1 }
    expect(ticksFrom(score, caret, playback, 1800, 1800)).toBe(0)
    expect(ticksFrom(score, caret, playback, 1800, 2400)).toBeCloseTo(TICKS)
    expect(ticksFrom(score, caret, playback, 1800, 3600 + 300)).toBeCloseTo(3.5 * TICKS)
  })
  it('counts from a caret inside its measure', () => {
    const caret = { ...startCaret(), measure: 0, tick: TICKS }
    expect(ticksFrom(score, caret, playback, 600, 1200)).toBeCloseTo(TICKS)
  })
  it('runs back before the caret for keys played in the count-in', () => {
    expect(ticksFrom(score, startCaret(), playback, 0, -300)).toBeCloseTo(-TICKS / 2)
  })
})
