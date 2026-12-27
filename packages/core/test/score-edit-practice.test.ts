import { describe, expect, it } from 'vitest'
import type { PlaybackScore, PracticeRecord } from '../src'
import {
  NEW_MEASURES,
  measureMapByIds,
  newScoreXml,
  readMusicXml,
  remapPractice,
  sameMeasures,
  trimmedMusicXml,
  writeMusicXml,
} from '../src/score-edit'

/** A score of one-second measures, played in the order of `ids` (an id
 * twice is a repeat). */
const playback = (ids: string[]): PlaybackScore => ({
  notes: [],
  beats: [],
  measures: ids.map((id, i) => ({
    index: i + 1,
    startMs: i * 1000,
    id,
    label: id.slice(1),
  })),
  durationMs: ids.length * 1000,
})
const m = (n: number) => Array.from({ length: n }, (_, i) => `m${i + 1}`)
const record = (
  positionMs: number,
  loop: [number, number] | null,
): PracticeRecord => ({
  id: 'r',
  pieceId: 'p',
  practisedAt: '2026-10-28T10:00:00.000Z',
  positionMs,
  bar: '',
  lastBar: '',
  progress: 0,
  loop: loop && { from: loop[0], to: loop[1], label: '' },
  playedMs: {},
  playedIn: {},
  createdAt: '2026-10-28T10:00:00.000Z',
  updatedAt: '2026-10-28T10:00:00.000Z',
  deleted: false,
  schemaVersion: 1,
})
/** `before` with the measures `gone` deleted */
const without = (before: string[], ...gone: string[]) => {
  const after = before.filter((id) => !gone.includes(id))
  return {
    after,
    map: measureMapByIds(before, after),
  }
}

describe('measureMapByIds', () => {
  it('maps each measure to where it is now', () => {
    expect(measureMapByIds(['a', 'b', 'c'], ['a', 'c', 'n'])).toEqual([
      0,
      null,
      1,
    ])
    expect(sameMeasures(measureMapByIds(['a', 'b'], ['a', 'b', 'n']))).toBe(
      true,
    )
    expect(sameMeasures([0, null])).toBe(false)
  })
})

describe('remapPractice', () => {
  it('keeps the position in its measure, at the same fraction', () => {
    const { after, map } = without(m(8), 'm2')
    const r = remapPractice(
      record(5250, null),
      playback(m(8)),
      playback(after),
      map,
    )
    // measure 6 at a quarter of it, now the fifth measure
    expect(r.positionMs).toBe(4250)
    expect(r.bar).toBe('6')
    expect(r.lastBar).toBe('8')
  })

  it('moves the loop with its measures, its ends inward', () => {
    const { after, map } = without(m(10), 'm1', 'm4')
    const r = remapPractice(
      record(0, [4, 6]),
      playback(m(10)),
      playback(after),
      map,
    )
    // measures 4–6 lose measure 4: now 5–6, the 3rd and 4th played
    expect(r.loop).toEqual({ from: 3, to: 4, label: '5–6' })
  })

  it('removes a loop whose measures were all deleted', () => {
    const { after, map } = without(m(10), 'm4', 'm5')
    const r = remapPractice(
      record(0, [4, 5]),
      playback(m(10)),
      playback(after),
      map,
    )
    expect(r.loop).toBeNull()
  })

  it('puts a position in a deleted measure at the start of the next', () => {
    const { after, map } = without(m(6), 'm3')
    const r = remapPractice(
      record(2500, null),
      playback(m(6)),
      playback(after),
      map,
    )
    expect(r.positionMs).toBe(2000)
    expect(r.bar).toBe('4')
  })

  it('keeps which time through a repeat the position was', () => {
    const before = playback(['m1', 'm2', 'm3', 'm2', 'm3', 'm4'])
    const after = playback(['m2', 'm3', 'm2', 'm3', 'm4'])
    const map = measureMapByIds(m(4), ['m2', 'm3', 'm4'])
    // the second time through measure 3, half way
    const r = remapPractice(record(4500, [4, 5]), before, after, map)
    expect(r.positionMs).toBe(3500)
    expect(r.loop).toEqual({ from: 3, to: 4, label: '2–3' })
  })
})

describe('newScoreXml', () => {
  const base = {
    title: 'Song & dance',
    composer: '',
    fifths: 1,
    mode: 'major' as const,
    beats: 3,
    beatType: 4,
    tempo: 100,
    staves: 2 as const,
    pickup: false,
  }

  it('starts with empty measures on a grand staff', () => {
    const score = readMusicXml(newScoreXml(base))
    expect(score.parts[0]!.measures).toHaveLength(NEW_MEASURES)
    expect(writeMusicXml(score)).toContain('Song &amp; dance')
  })

  it('starts with a one-beat pickup when asked', () => {
    const score = readMusicXml(
      newScoreXml({ ...base, staves: 1, pickup: true }),
    )
    const [first] = score.parts[0]!.measures
    expect(score.parts[0]!.measures).toHaveLength(NEW_MEASURES + 1)
    expect(first!.attrs).toMatchObject({ number: '0', implicit: 'yes' })
  })
})

describe('trimmedMusicXml', () => {
  it('drops the empty measures at the end, and nothing else', () => {
    const xml = newScoreXml({
      title: 'Empty',
      composer: '',
      fifths: 0,
      mode: 'major',
      beats: 4,
      beatType: 4,
      tempo: 100,
      staves: 1,
      pickup: false,
    })
    const trimmed = trimmedMusicXml(xml)!
    expect(readMusicXml(trimmed).parts[0]!.measures).toHaveLength(1)
    expect(trimmedMusicXml(trimmed)).toBeUndefined()
  })
})
