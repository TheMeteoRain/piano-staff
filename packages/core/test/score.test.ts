import { describe, expect, it } from 'vitest'
import { clip, onPaper, PAPER_VIEW, type PlaybackScore } from '../src/score'

describe('onPaper', () => {
  it('caps a wide view at the printed page for its zoom', () => {
    expect(onPaper({ width: 3000, height: 2000, zoom: 1 })).toEqual({
      width: 1004,
      height: 1377,
      zoom: 1,
    })
    const { width, height, zoom } = PAPER_VIEW
    expect(onPaper({ width: 3000, height: 2000, zoom })).toEqual({
      width,
      height,
      zoom,
    })
  })

  it('keeps a view smaller than the page', () => {
    const view = { width: 390, height: 700, zoom: 1 }
    expect(onPaper(view)).toEqual(view)
  })
})

describe('clip', () => {
  it('keeps the start of a score and cuts off the notes held over', () => {
    const score = {
      durationMs: 4000,
      notes: [
        { timeMs: 0, durationMs: 500 },
        { timeMs: 900, durationMs: 2000 },
        { timeMs: 1000, durationMs: 500 },
      ],
      beats: [{ timeMs: 0 }, { timeMs: 1000 }],
    } as unknown as PlaybackScore
    const start = clip(score, 1000)
    expect(start.durationMs).toBe(1000)
    expect(start.notes.map((n) => [n.timeMs, n.durationMs])).toEqual([[0, 500], [900, 100]])
    expect(start.beats).toHaveLength(1)
    // a piece shorter than that stays whole
    expect(clip(score, 9000)).toEqual(score)
  })
})
