import { describe, expect, it } from 'vitest'
import {
  A4,
  measurePages,
  pageScale,
  pageLabel,
  spreadOf,
  spreadPages,
} from '../src/paper'

describe('measurePages', () => {
  it('finds the page each bar is engraved on', () => {
    const page = (...ids: string[]) =>
      `<svg>${ids.map((id) => `<g id="${id}" class="measure" data-n="1"><g class="staff"/></g>`).join('')}</svg>`
    const pages = measurePages([page('m1', 'm2'), page('m3')])
    expect([...pages]).toEqual([
      ['m1', 0],
      ['m2', 0],
      ['m3', 1],
    ])
  })

  it('reads the id wherever it sits in the tag, and skips other groups', () => {
    const svg = `<g class="measure" id="b"/><g class="measureNumber" id="x"/>`
    expect([...measurePages([svg])]).toEqual([['b', 0]])
  })
})

describe('spreads', () => {
  it('pairs pages 1|2, 3|4, and leaves an odd last page alone', () => {
    expect(spreadPages(0, 5)).toEqual([0, 1])
    expect(spreadPages(2, 5)).toEqual([4])
    expect(spreadOf(3)).toBe(1)
  })

  it('numbers a page', () => {
    expect(pageLabel(1, 5)).toBe('Page 2 of 5')
    expect(pageLabel(4, 5)).toBe('Page 5 of 5')
  })
})

describe('pageScale', () => {
  it('fits the page width with 24px on each side, up to the music at 100%', () => {
    expect(pageScale({ width: 390, height: 700 }, false)).toBeCloseTo(
      342 / A4.width,
    )
    // engraved at 70%, the page grows until its music is as large as at 100%
    expect(pageScale({ width: 2000, height: 1200 }, false)).toBeCloseTo(1 / 0.7)
  })

  it('fits a whole spread', () => {
    // wide and short: the height decides
    const scale = pageScale({ width: 1600, height: 680 }, true)
    expect(scale * A4.height).toBeCloseTo(632)
    // narrow: the two pages and the gap fill the width less the margins
    const narrow = pageScale({ width: 1080, height: 1200 }, true)
    expect(2 * narrow * A4.width + 32).toBeCloseTo(1032)
  })
})
