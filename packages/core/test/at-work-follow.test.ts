import { describe, expect, it } from 'vitest'
import type { ReadingProgress, SeenPhoto } from '../src'
import { followReading, writtenShare, type Picture } from '../src/at-work'

const page = (written: number, of = 5): SeenPhoto => ({
  pages: 1,
  lines: Array.from({ length: of }, (_, k) => (k < written ? { measures: 4, done: true } : { measures: 0 })),
})
const at = (step: ReadingProgress['step'], seen: SeenPhoto[] = []): ReadingProgress => ({ step, share: 0, lines: 0, seen })

/** Plays the view at 60 frames a second until `until`, or for `ms`. */
function play(view: ReturnType<typeof followReading>, from: number, ms: number, until: (p: Picture) => boolean = () => false) {
  let t = from
  let picture = view.frame(t)
  while (t < from + ms && !until(picture)) picture = view.frame((t += 1000 / 60))
  return { t, picture }
}

describe('the picture follows the reading', () => {
  it.each([1, 2, 5, 10, 60])('is done within 3 s of an instant reading of %i photos', (photos) => {
    const view = followReading(photos, true)
    view.report(at('photos'))
    view.frame(0)
    view.report(at('ready', Array.from({ length: photos }, () => page(5))))
    const { t, picture } = play(view, 0, 10_000, (p) => p.step === 'ready')
    expect(picture).toMatchObject({ step: 'ready', written: 1 })
    expect(t).toBeLessThan(3000)
  })

  it('stays scrambled until the music is found, then gathers before it writes', () => {
    const view = followReading(2, true)
    view.report(at('photos'))
    view.report(at('lines', [page(0)]))
    expect(play(view, 0, 5000).picture).toMatchObject({ step: 'finding', gather: 0, written: 0 })
    view.report(at('notes', [page(3), page(0)]))
    const { t, picture } = play(view, 5000, 400)
    expect(picture).toMatchObject({ step: 'writing', page: 0, written: 0 })
    expect(play(view, t, 1000).picture.written).toBeGreaterThan(0.2)
  })

  it('never passes the reading, waits where it is, and finishes only at Ready', () => {
    const view = followReading(2, true)
    view.report(at('photos'))
    view.frame(0)
    view.report(at('notes', [page(2), page(0)]))
    let { t, picture } = play(view, 0, 20_000)
    // 2 of 5 lines on the first of two pages
    expect(picture).toMatchObject({ page: 0, slide: 0, step: 'writing' })
    expect(picture.written).toBeCloseTo(0.4)
    expect(picture.still).toBeDefined()
    view.report(at('checking', [page(5), page(5)]))
    ;({ t, picture } = play(view, t, 20_000))
    expect(picture).toMatchObject({ page: 1, written: 1, slide: 0, step: 'writing' })
    view.report(at('ready', [page(5), page(5)]))
    expect(play(view, t, 100).picture.step).toBe('ready')
  })

  it('opened mid-reading, it stands where the reading is without playing', () => {
    const view = followReading(1)
    view.report(at('notes', [page(3)]))
    expect(view.frame(0)).toMatchObject({ gather: 1, step: 'writing' })
    expect(view.frame(0).written).toBeCloseTo(0.6)
    const over = followReading(3)
    over.report(at('ready', [page(5), page(5), page(5)]))
    expect(over.frame(0)).toMatchObject({ step: 'ready', page: 2, written: 1 })
  })

  it('marks the measures to look at once ready', () => {
    const view = followReading(1)
    const [seen] = [page(5)]
    seen.lines[0]!.off = [2]
    view.report(at('ready', [seen]))
    expect(view.frame(0).marks.flat()).toHaveLength(1)
  })

  it('a line being read never counts as whole', () => {
    expect(writtenShare({ seen: [{ pages: 1, lines: [{ measures: 50 }] }] })).toBeLessThan(1)
    expect(writtenShare({})).toBe(0)
  })
})
