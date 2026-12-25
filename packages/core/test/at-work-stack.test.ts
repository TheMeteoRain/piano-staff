import { describe, expect, it } from 'vitest'
import type { ReadingProgress, SeenLine } from '../src'
import { marksFor, stackTimeline } from '../src/at-work'

const line = (more: Partial<SeenLine> = {}): SeenLine => ({ measures: 0, ...more })
const at = (step: ReadingProgress['step'], photo: number | undefined, lines: SeenLine[][], more: Partial<ReadingProgress> = {}): ReadingProgress => ({
  step,
  ...(photo ? { photo } : {}),
  share: 0.5,
  lines: lines.flat().length,
  ...(lines.length ? { seen: lines.map((l) => ({ pages: 1, lines: l })) } : {}),
  ...more,
})
const START: ReadingProgress = { step: 'photos', photo: 1, share: 0, lines: 0 }

/** the papers' order in the pile at time t, top first */
const order = (frame: ReturnType<ReturnType<typeof stackTimeline>['frame']>) =>
  frame.papers
    .map((p, i) => ({ i: i + 1, z: p.z, o: p.opacity }))
    .filter((p) => p.o === 1)
    .sort((a, b) => b.z - a.z)
    .map((p) => p.i)

describe('the stack', () => {
  it('lands the photos one after another, last to first, so photo 1 is on top', () => {
    const view = stackTimeline(3)
    view.report(START, 0)
    // the reader prepares all three at once: the view still gives each 1.1s
    view.report(at('lines', 1, []), 10)
    expect(order(view.frame(500))).toEqual([3])
    expect(order(view.frame(1700))).toEqual([2, 3])
    expect(order(view.frame(2800))).toEqual([1, 2, 3])
    expect(view.frame(2800).step).toBe(0)
    // each landed photo gets its stamp; nothing slides to the back
    expect(view.frame(2700).papers[2]!.stamp).toBe(0)
    expect(view.frame(900).papers[2]!.stamp).toBe(1)
  })

  it('a view opened as the reading starts lands every photo, even when its first report is past preparing', () => {
    const view = stackTimeline(3, true)
    view.report(at('lines', 1, []), 0)
    expect(order(view.frame(0))).toEqual([])
    expect(order(view.frame(500))).toEqual([3])
    expect(order(view.frame(2800))).toEqual([1, 2, 3])
    expect(view.frame(900).papers[2]!.stamp).toBe(1)
    // a view opened mid-reading draws the photos already prepared as they stand
    const reopened = stackTimeline(3)
    reopened.report(at('lines', 1, []), 0)
    expect(order(reopened.frame(0))).toEqual([1, 2, 3])
  })

  it('a fresh view lands the photos from the press while the reader loads; each stamp waits for its photo', () => {
    // the real reader: 2 s of loading, then both photos prepared within 50 ms
    const view = stackTimeline(2, true)
    view.report({ step: 'photos', share: 0, lines: 0 }, 0)
    expect(order(view.frame(500))).toEqual([2])
    expect(order(view.frame(1700))).toEqual([1, 2])
    expect(view.frame(1700).papers[0]!.stamp).toBe(0)
    view.report(at('photos', 2, []), 1950)
    view.report(at('lines', 1, []), 2000)
    expect(view.frame(1990).papers[0]!.stamp).toBe(0)
    expect(view.frame(2250).papers[0]!.stamp).toBe(1)
    // preparing ends 350ms after the last stamp: the detecting turn starts, and the stamp goes in 250ms
    expect(view.frame(2340).step).toBe(0)
    const looking = view.frame(2350)
    expect(looking.step).toBe(1)
    expect(looking.papers[0]!.corners).toBe('look')
    expect(view.frame(2350 + 125).papers[0]!.stamp).toBeLessThanOrEqual(0.5)
    expect(view.frame(2350 + 250).papers[0]!.stamp).toBe(0)
  })

  it('a single page keeps each stamp until the view starts its next step, then it fades', () => {
    const view = stackTimeline(1, true)
    view.report({ step: 'photos', share: 0, lines: 0 }, 0)
    view.report(at('lines', 1, []), 2000)
    view.report(at('lines', 1, [[line()]]), 2500)
    view.report(at('straighten', 1, [[line()]]), 2600)
    view.report(at('notes', 1, [[line({ measures: 1 })]], { line: 1 }), 2700)
    view.report(at('notes', 1, [[line({ measures: 4, done: true })]], { line: 1 }), 2800)
    view.report(at('checking', undefined, [[line({ measures: 4, done: true, off: [] })]]), 2900)
    view.report(at('ready', undefined, [[line({ measures: 4, done: true, off: [] })]]), 3000)
    const starts: number[] = []
    for (let t = 0, step = 0; t < 20_000; t += 10) {
      const now = view.frame(t).step
      if (now !== step && now <= 4) starts.push(t)
      step = now
    }
    expect(starts).toHaveLength(4)
    for (const s of starts) {
      expect(view.frame(s - 10).papers[0]!.stamp).toBe(1)
      expect(view.frame(s + 250).papers[0]!.stamp).toBe(0)
    }
  })

  it('a view opened mid-transcribing draws no stamp from an earlier step', () => {
    for (const n of [1, 2]) {
      const view = stackTimeline(n)
      const lines = Array.from({ length: n }, () => [line({ measures: 1 }), line()])
      view.report(at('notes', 1, lines, { line: 1 }), 0)
      for (const t of [0, 500, 2000, 10_000]) expect(view.frame(t).papers.map((p) => p.stamp)).toEqual(Array(n).fill(0))
    }
  })

  it('looks at the top paper until its lines are known, then decrypts them, stamps it and slides it to the back', () => {
    const view = stackTimeline(2)
    view.report(START, 0)
    view.report(at('lines', 1, []), 0)
    const looking = 2200 + 500
    expect(view.frame(looking).step).toBe(1)
    expect(view.frame(looking).papers[0]!.corners).toBe('look')
    expect(view.frame(looking).papers[0]!.lines).toEqual([])
    // the reader takes 3 s on photo 1: the corners keep breathing
    expect(view.frame(4000).papers[0]!.corners).toBe('look')
    view.report(at('lines', 2, [[line(), line(), line()]]), 5000)
    // 4 lines on every paper, whatever the photo holds
    const lines = view.frame(5000 + 150).papers[0]!.lines
    expect(lines).toHaveLength(4)
    expect(lines[0]!.outline).toBeGreaterThan(0)
    expect(lines[3]!.outline).toBeUndefined()
    const done = view.frame(5000 + 1000)
    expect(done.papers[0]!.clear).toBe(true)
    expect(done.papers[0]!.lines.every((l) => l.shown)).toBe(true)
    expect(done.papers[0]!.stamp).toBeGreaterThan(0)
    // slid to the back: photo 2 is on top
    expect(order(view.frame(5000 + 1000 + 900))).toEqual([2, 1])
  })

  it('never slides a single paper', () => {
    const view = stackTimeline(1)
    view.report(START, 0)
    view.report(at('straighten', 1, [[line()]]), 0)
    const xs = [3000, 3500, 4000, 4500, 5000, 5500, 6000].map((t) => view.frame(t).papers[0]!.x)
    expect(new Set(xs).size).toBe(1)
  })

  it('straightens the tilted photo into the frame over at least 1.6s', () => {
    const view = stackTimeline(1)
    view.report(START, 0)
    view.report(at('lines', 1, []), 0)
    view.report(at('lines', 1, [[line()]]), 0)
    view.report(at('notes', 1, [[line()]], { line: 1 }), 0)
    const from = view.frame(0).papers[0]!
    expect(from.level).toBe(0)
    // preparing 1.1 s, detecting 1 + 0.3 + 0.7 s: straightening from 3.1 s
    expect(view.frame(3100 + 100).guides).toBe(true)
    expect(view.frame(3100 + 100).papers[0]!.corners).toBe('on')
    expect(view.frame(3100 + 1000).papers[0]!.level).toBeGreaterThan(0.5)
    expect(view.frame(3100 + 1500).guides).toBe(false)
    expect(view.frame(3100 + 1500).papers[0]!.level).toBe(1)
    expect(view.frame(3100 + 1500).step).toBe(2)
    expect(view.frame(3100 + 1700).step).toBe(3)
  })

  it('writes only the measures the reader reported, a measure at a time, behind the caret', () => {
    const view = stackTimeline(1)
    view.report(at('notes', 1, [[line({ measures: 1 }), line()]], { line: 1 }), 0)
    // opened while transcribing: what was read is drawn at once
    expect(view.frame(0).papers[0]!.lines[0]).toMatchObject({ written: 1, caret: 1, done: false })
    view.report(at('notes', 1, [[line({ measures: 5 }), line()]], { line: 1 }), 1000)
    // the last illustrated measure waits for the line's end
    expect(view.frame(1100).papers[0]!.lines[0]).toMatchObject({ written: 3, fresh: 2, caret: 3 })
    expect(view.frame(1600).papers[0]!.lines[0]!.fresh).toBeUndefined()
    view.report(at('notes', 1, [[line({ measures: 6, done: true }), line()]], { line: 2 }), 2000)
    expect(view.frame(2000).papers[0]!.lines[0]).toMatchObject({ written: 4, done: true })
    expect(view.frame(2000).papers[0]!.lines[1]!.caret).toBe(0)
  })

  it("verifies the top page only, 200ms a line, with marks by the whole score's share; Ready follows", () => {
    const view = stackTimeline(1)
    const lines = (off?: number[][]) =>
      [[0, 1, 2].map((k) => line({ measures: 4, done: true, ...(off ? { off: off[k] } : {}) }))]
    view.report(at('notes', 1, lines(), { line: 3 }), 0)
    view.report(at('checking', undefined, lines()), 1000)
    // the real check isn't done: no badge yet
    expect(view.frame(1100).step).toBe(4)
    expect(view.frame(1100).papers[0]!.lines.map((l) => l.check)).toEqual([undefined, undefined, undefined, undefined])
    // 6 of 12 measures don't add up: half the page's 16 measures are marked
    view.report(at('checking', undefined, lines([[0, 1], [2, 3], [0, 1]])), 1200)
    const checks = (t: number) => view.frame(t).papers[0]!.lines.map((l) => l.check)
    expect(checks(1200)).toEqual(['off', undefined, undefined, undefined])
    expect(checks(1400)).toEqual(['off', 'off', undefined, undefined])
    expect(checks(1800)).toEqual(['off', 'off', 'off', 'off'])
    expect(view.frame(1800).papers[0]!.lines.flatMap((l) => l.marks)).toHaveLength(8)
    expect(view.frame(1200 + 4 * 200 + 249).step).toBe(4)
    expect(view.frame(1200 + 4 * 200 + 250).step).toBe(5)
  })

  it('verifies only the top page, 600ms after the last page slid to the back', () => {
    const view = stackTimeline(2)
    const lines = [[line({ measures: 4, done: true, off: [] })], [line({ measures: 4, done: true, off: [] })]]
    view.report(at('ready', undefined, lines), 0)
    const settled = view.frame(1e6)
    expect(settled.papers[0]!.lines.map((l) => l.check)).toEqual(['ok', 'ok', 'ok', 'ok'])
    expect(settled.papers[1]!.lines.map((l) => l.check)).toEqual([undefined, undefined, undefined, undefined])
  })

  it('takes the stamp off a single page as the next step starts', () => {
    const view = stackTimeline(1)
    view.report(START, 0)
    view.report(at('lines', 1, []), 0)
    view.report(at('lines', 1, [[line()]]), 0)
    view.report(at('notes', 1, [[line()]], { line: 1 }), 0)
    // straightening from 3.1 s, its stamp from 4.35 s, transcribing from 4.7 s
    expect(view.frame(4600).papers[0]!.stamp).toBe(1)
    expect(view.frame(4700 + 300).step).toBe(3)
    expect(view.frame(4700 + 300).papers[0]!.stamp).toBe(0)
  })
})

describe('marks', () => {
  it("apply the score's share to the 16 measures a page shows, at least one, spread evenly", () => {
    const count = (share: number) => marksFor(share).flat().length
    expect(count(0)).toBe(0)
    expect(count(0.01)).toBe(1)
    expect(count(0.5)).toBe(8)
    expect(count(1)).toBe(16)
    // half the measures: two in every line
    expect(marksFor(0.5).map((m) => m.length)).toEqual([2, 2, 2, 2])
  })
})

/** A page of `n` real lines, transcribed a line a second from 0 (each line
 * written at k·1000 + 1000), then every line done. */
function rounds(n: number) {
  const view = stackTimeline(1)
  const page = (written: number, measures = 0) =>
    Array.from({ length: n }, (_, k) => line(k < written ? { measures: 4, done: true } : k === written ? { measures } : {}))
  view.report(at('notes', 1, [page(0)], { line: 1 }), 0)
  for (let k = 1; k <= n; k++) view.report(at('notes', 1, [page(k)], k < n ? { line: k + 1 } : {}), k * 1000)
  return view
}

describe('lines on a page, in rounds', () => {
  const slots = (view: ReturnType<typeof stackTimeline>, t: number) =>
    view.frame(t).papers[0]!.lines.map((l) => [l.round, l.line ?? null])

  it('a page of 1 line: slot 1 holds it, the other three are the flourish', () => {
    const view = rounds(1)
    expect(slots(view, 500)).toEqual([[0, 0], [0, null], [0, null], [0, null]])
    // the flourish: measures 30ms apart from 500ms before the page's transcribing ends (1000 + 350)
    expect(view.frame(849).papers[0]!.lines[1]!.written).toBe(0)
    expect(view.frame(850).papers[0]!.lines.map((l) => l.written)).toEqual([0, 0, 0, 0])
    expect(view.frame(850 + 4 * 30).papers[0]!.lines[1]!.written).toBe(1)
    expect(view.frame(850 + 15 * 30).papers[0]!.lines.map((l) => l.written)).toEqual([4, 4, 4, 4])
    expect(view.frame(1350).papers[0]!.lines.every((l) => l.done)).toBe(true)
  })

  it('a page of 3 lines: one flourish slot, never a second round', () => {
    const view = rounds(3)
    expect(slots(view, 2500)).toEqual([[0, 0], [0, 1], [0, 2], [0, null]])
    // the flourish writes slot 4 from 3.21 s, a measure every 30ms, done before the page's end (3.35 s)
    expect(view.frame(3209).papers[0]!.lines[3]!.written).toBe(0)
    expect(view.frame(3299).papers[0]!.lines[3]!.done).toBe(false)
    expect(view.frame(3300).papers[0]!.lines[3]!.done).toBe(true)
    expect(view.frame(3350).papers[0]!.lines.every((l) => l.done)).toBe(true)
    expect(view.frame(3350).papers[0]!.lines.some((l) => l.wave)).toBe(false)
  })

  it('a page of 4 lines fills the four slots, with no flourish and no second round', () => {
    const view = rounds(4)
    expect(slots(view, 3500)).toEqual([[0, 0], [0, 1], [0, 2], [0, 3]])
    expect(view.frame(3500).papers[0]!.lines[3]!.caret).toBe(0)
    expect(view.frame(3500).papers[0]!.lines[3]!.written).toBe(0)
  })

  it('a page of 5 lines: line 5 in slot 1 of round 2 after a reset wave, three flourish slots', () => {
    const view = rounds(5)
    // round 2 starts when line 4 is written (4 s): the wave clears slot 1 at once, then each slot 90ms later
    expect(slots(view, 3999)).toEqual([[0, 0], [0, 1], [0, 2], [0, 3]])
    expect(slots(view, 4000)).toEqual([[1, 4], [0, 1], [0, 2], [0, 3]])
    expect(slots(view, 4090)).toEqual([[1, 4], [1, null], [0, 2], [0, 3]])
    expect(slots(view, 4270)).toEqual([[1, 4], [1, null], [1, null], [1, null]])
    // each slot's wave lasts 300ms from its own start
    const waves = (t: number) => view.frame(t).papers[0]!.lines.map((l) => l.wave)
    expect(waves(4000)).toEqual([true, false, false, false])
    expect(waves(4100)).toEqual([true, true, false, false])
    expect(waves(4299)).toEqual([true, true, true, true])
    expect(waves(4300)).toEqual([false, true, true, true])
    expect(waves(4570)).toEqual([false, false, false, false])
    // the new round starts on empty staves, the caret on slot 1
    expect(view.frame(4300).papers[0]!.lines.map((l) => l.written)).toEqual([0, 0, 0, 0])
    expect(view.frame(4300).papers[0]!.lines[0]!.caret).toBe(0)
    // and ends with 4 written lines
    expect(view.frame(5350).papers[0]!.lines.every((l) => l.done && l.written === 4)).toBe(true)
  })

  it('a page of 12 lines: three rounds of four, the texts aside', () => {
    const view = rounds(12)
    expect(slots(view, 6500)).toEqual([[1, 4], [1, 5], [1, 6], [1, 7]])
    expect(view.frame(6500).papers[0]!.lines[2]!.caret).toBe(0)
    expect(slots(view, 8050)).toEqual([[2, 8], [1, 5], [1, 6], [1, 7]])
    expect(slots(view, 11500)).toEqual([[2, 8], [2, 9], [2, 10], [2, 11]])
    expect(view.frame(12350).papers[0]!.lines.every((l) => l.done)).toBe(true)
    expect(view.frame(12350).papers[0]!.lines.map((l) => l.final)).toEqual([false, false, false, true])
  })
})
