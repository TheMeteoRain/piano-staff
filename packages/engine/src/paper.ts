// The music as printed pages on screen (DESIGN.md, Page breaks and two
// pages): the pages Ctrl+P prints, each drawn as an A4 sheet, down the
// screen or side by side in spreads of two.

import { PAPER_VIEW } from '@piano-staff/core'

/** An A4 sheet at 96 dpi in CSS pixels, and the margin printing leaves
 * around the music (12 mm, PrintScore) */
export const A4 = { width: 794, height: 1123, margin: 45 }
/** the ground between pages and beside them */
export const PAGE_GAP = 32
export const PAGE_SIDE = 24
/** the sheet area Two pages needs */
export const TWO_PAGES_AREA = { width: 1000, height: 600 }

/** The page (0-based) each bar is engraved on, by its element id, read
 * from the engraved pages. */
export function measurePages(pages: string[]): Map<string, number> {
  const at = new Map<string, number>()
  pages.forEach((svg, page) => {
    for (const [tag] of svg.matchAll(/<g\b[^>]*\bclass="measure[\s"][^>]*>/g)) {
      const id = tag.match(/\bid="([^"]+)"/)?.[1]
      if (id) at.set(id, page)
    }
  })
  return at
}

/** The pages (0-based) of a spread: 1|2, 3|4, …; an odd last page alone. */
export function spreadPages(spread: number, pageCount: number): number[] {
  return [2 * spread, 2 * spread + 1].filter((p) => p < pageCount)
}

export const spreadOf = (page: number) => Math.floor(page / 2)

/** Each page's number sits centred in its bottom margin, this far above the
 * page's bottom edge at real size: "Page 2 of 5" */
export const PAGE_NUMBER_BOTTOM = 16
export const pageLabel = (page: number, pageCount: number) =>
  `Page ${page + 1} of ${pageCount}`

/** How large an A4 sheet is drawn at the default zoom (1 is its real size):
 * a page as wide as the area with PAGE_SIDE on each side, or a whole spread
 * inside the area with PAGE_SIDE around it; never larger than the music is
 * without page breaks at 100% (pages are engraved at PAPER_VIEW's zoom), so
 * turning page breaks on keeps the music's size where there is room. */
export function pageScale(
  area: { width: number; height: number },
  spreads: boolean,
): number {
  const fit = spreads
    ? Math.min(
        (area.width - 2 * PAGE_SIDE - PAGE_GAP) / (2 * A4.width),
        (area.height - 2 * PAGE_SIDE) / A4.height,
      )
    : (area.width - 2 * PAGE_SIDE) / A4.width
  return Math.max(0.1, Math.min(1 / PAPER_VIEW.zoom, fit))
}
