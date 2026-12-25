import { describe, expect, it } from 'vitest'
import type { LoadedScore } from '@piano-staff/core'
import {
  barIndexAt,
  loopRows,
  playheadAt,
  timeAt,
  type BarBox,
  type SheetGeometry,
} from '../src'

// two bars on one line, a third on the next line
const bar = (x: number, y: number): BarBox => ({
  x,
  y,
  w: 100,
  h: 40,
  first: false,
  line: y,
  inkTop: y,
})
const one = bar(0, 0)
const two = bar(100, 0)
const three = bar(0, 80)
const geometry: SheetGeometry = {
  bars: new Map(),
  anchors: [
    { timeMs: 0, x: 20, bar: one },
    { timeMs: 500, x: 60, bar: one },
    { timeMs: 1000, x: 120, bar: two },
    { timeMs: 2000, x: 20, bar: three },
  ],
}

describe('playheadAt', () => {
  it('sits on each note as it starts and moves forward between them', () => {
    expect(playheadAt(geometry, 500)!.x).toBe(60)
    expect(playheadAt(geometry, 1000)!.x).toBe(120)
    let last = -Infinity
    for (let t = 0; t <= 1000; t += 10) {
      const x = playheadAt(geometry, t)!.x
      expect(x).toBeGreaterThanOrEqual(last)
      last = x
    }
  })

  it('changes speed smoothly as it passes a note', () => {
    const speed = (t: number) =>
      (playheadAt(geometry, t + 1)!.x - playheadAt(geometry, t - 1)!.x) / 2
    // 0.08 px/ms before the note at 500, 0.12 after: no step at the note
    expect(Math.abs(speed(501) - speed(499))).toBeLessThan(0.002)
  })

  it('crosses a barline without a jump', () => {
    const before = playheadAt(geometry, 999)!.x
    const after = playheadAt(geometry, 1000)!.x
    expect(after - before).toBeLessThan(1)
  })

  it('runs to the end of the line, then starts the next line', () => {
    expect(playheadAt(geometry, 1999)!.x).toBeCloseTo(194, 0)
    expect(playheadAt(geometry, 1500)!.x).toBeCloseTo(157, 0)
    expect(playheadAt(geometry, 2000)).toEqual({ x: 20, y: 80, h: 40 })
  })
})

describe('timeAt', () => {
  // the same three bars, bar two repeated, and the end of the piece
  const repeated: SheetGeometry = {
    bars: new Map([
      ['m1', one],
      ['m2', two],
      ['m3', three],
    ]),
    anchors: [
      ...geometry.anchors.slice(0, 3),
      { timeMs: 1500, x: 120, bar: two },
      ...geometry.anchors.slice(3),
      { timeMs: 3000, x: 94, bar: three },
    ],
  }

  it('finds the note under the playhead again, on every line', () => {
    for (const t of [0, 500, 1000, 1500, 2000]) {
      const at = playheadAt(repeated, t)!
      expect(timeAt(repeated, at.x, at.y + at.h / 2, t)).toBe(t)
    }
  })

  it('snaps to the nearest note on the nearest line', () => {
    // between the notes at 20 and 60, nearer 60; above the first line
    expect(timeAt(geometry, 50, -30)).toBe(500)
    // in the gap between the lines, nearer the second
    expect(timeAt(repeated, 190, 70)).toBe(2000)
  })

  it('picks the pass through a repeat nearest to the playhead', () => {
    expect(timeAt(repeated, 120, 20, 0)).toBe(1000)
    expect(timeAt(repeated, 120, 20, 1600)).toBe(1500)
  })

  it('never lands on the end of the piece', () => {
    expect(timeAt(repeated, 100, 100)).toBe(2000)
  })
})

describe('barIndexAt', () => {
  const geometry: SheetGeometry = {
    bars: new Map([
      ['m1', one],
      ['m2', two],
      ['m3', three],
    ]),
    anchors: [],
  }
  // played as 1, 2, 2 (a repeat), 3
  const measures = ['m1', 'm2', 'm2', 'm3'].map((id, i) => ({
    index: i + 1,
    startMs: i * 1000,
    id,
    label: id.slice(1),
  }))

  it('finds the bar under a point, or the nearest on the nearest line', () => {
    expect(barIndexAt(geometry, measures, 50, 20)).toBe(1)
    expect(barIndexAt(geometry, measures, 150, 20)).toBe(2)
    expect(barIndexAt(geometry, measures, 400, -50)).toBe(2)
    expect(barIndexAt(geometry, measures, 10, 300)).toBe(4)
  })

  it('picks the pass through a repeat nearest to a bar', () => {
    expect(barIndexAt(geometry, measures, 150, 20, 4)).toBe(3)
  })
})

describe('pages side by side', () => {
  const measures = [
    { index: 1, startMs: 0, id: 'a', label: '1' },
    { index: 2, startMs: 1000, id: 'b', label: '2' },
  ]
  const left = { left: 0, right: 500 }
  const right = { left: 532, right: 1032 }
  // the right page's first line is a little higher than the left page's
  const sheet: SheetGeometry = {
    bars: new Map([
      ['a', { ...bar(50, 10), line: 0, page: left }],
      ['b', { ...bar(580, 0), line: 1, page: right }],
    ]),
    anchors: [],
  }

  it('finds the bar on the page under the point', () => {
    expect(barIndexAt(sheet, measures, 100, 30)).toBe(1)
    expect(barIndexAt(sheet, measures, 600, 30)).toBe(2)
  })
})

describe('loopRows', () => {
  it('puts the bracket above everything engraved on the line', () => {
    const score = {
      playback: {
        measures: [
          { index: 1, startMs: 0, id: 'a', label: '1' },
          { index: 2, startMs: 1000, id: 'b', label: '2' },
        ],
      },
    } as unknown as LoadedScore
    const sheet: SheetGeometry = {
      bars: new Map([
        ['a', { ...bar(0, 0), inkTop: 0 }],
        ['b', { ...bar(100, 0), inkTop: -30 }],
      ]),
      anchors: [],
    }
    const { rows } = loopRows(sheet, score, { from: 1, to: 2 })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ y: 0, w: 200, top: -30 })
  })

  it('draws a band on each page of a loop across a page break, side by side', () => {
    const score = {
      playback: {
        measures: [
          { index: 1, startMs: 0, id: 'a', label: '1' },
          { index: 2, startMs: 1000, id: 'b', label: '2' },
        ],
      },
    } as unknown as LoadedScore
    // the last line of the left page and the first of the right page
    const sheet: SheetGeometry = {
      bars: new Map([
        ['a', { ...bar(0, 0), line: 4 }],
        ['b', { ...bar(600, 0), line: 5, first: true }],
      ]),
      anchors: [],
    }
    const { rows } = loopRows(sheet, score, { from: 1, to: 2 })
    expect(rows.map((r) => [r.x, r.w])).toEqual([
      [0, 100],
      [600, 100],
    ])
  })
})
