import type { BrowseLook } from '@piano-staff/core'

/** How a list lays its pieces out: how many in a row, and how tall a row is. */
export interface Layout {
  columns: number
  row: number
}

// the least room one piece needs
const WIDTH = { lines: 270, pages: 176 }

/** From the width the list really has, so a page open beside it gives fewer
 * in a row. Names take a second line for the composer in a narrow list. */
export function layoutOf(look: BrowseLook, width: number): Layout {
  if (look === 'names') return { columns: 1, row: width < 560 ? 60 : 44 }
  return {
    columns: Math.max(1, Math.floor(width / WIDTH[look])),
    row: look === 'lines' ? 128 : 268,
  }
}

/** The pieces to draw: the rows in sight and two more each way. */
export function inSight(
  { columns, row }: Layout,
  count: number,
  top: number,
  height: number,
): { from: number; to: number } {
  const first = Math.max(0, Math.floor(top / row) - 2)
  const last = Math.ceil((top + height) / row) + 2
  return { from: Math.min(count, first * columns), to: Math.min(count, last * columns) }
}

/** Where a list that lays its pieces out anew scrolls to, so the piece that
 * was at its top stays there. */
export function keptTop(was: Layout, now: Layout, top: number): number {
  if (was.columns === now.columns && was.row === now.row) return top
  const piece = Math.round(top / was.row) * was.columns
  return Math.floor(piece / now.columns) * now.row
}

/** The least scrolling that brings a piece into sight. */
export function revealTop({ columns, row }: Layout, at: number, top: number, height: number): number {
  const y = Math.floor(at / columns) * row
  if (y < top) return y
  return y + row > top + height ? y + row - height : top
}
