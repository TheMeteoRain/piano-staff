import { expect, it } from 'vitest'
import { inSight, keptTop, layoutOf, revealTop } from './layout'

it('fits as many in a row as have room', () => {
  expect([1140, 820, 480].map((w) => layoutOf('lines', w).columns)).toEqual([4, 3, 1])
  expect([1140, 820, 480, 100].map((w) => layoutOf('pages', w).columns)).toEqual([6, 4, 2, 1])
  expect(layoutOf('names', 480)).toEqual({ columns: 1, row: 60 })
})
it('draws only the rows in sight', () => {
  const lines = layoutOf('lines', 1140)
  expect(inSight(lines, 10_000, 0, 600)).toEqual({ from: 0, to: 28 })
  const { from, to } = inSight(lines, 10_000, 128 * 1000, 600)
  expect(from).toBeLessThan(4000)
  expect(to - from).toBeLessThan(50)
  expect(inSight(lines, 3, 0, 600)).toEqual({ from: 0, to: 3 })
})
it('keeps its place in a new layout and brings a piece into sight', () => {
  const lines = layoutOf('lines', 1140)
  const names = layoutOf('names', 1140)
  // the row at the top starts with piece 40
  expect(keptTop(lines, names, 10 * 128)).toBe(40 * 44)
  expect(keptTop(names, lines, 40 * 44)).toBe(10 * 128)
  expect(revealTop(names, 0, 500, 300)).toBe(0)
  expect(revealTop(names, 20, 0, 300)).toBe(21 * 44 - 300)
  expect(revealTop(names, 2, 0, 300)).toBe(0)
})
