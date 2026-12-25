import type { NotationRenderer } from '@piano-staff/core'
import { staffWindow } from '@piano-staff/engine'

// thumbnails engraved once per visit; game staves change every question and
// are not kept
const cache = new Map<string, Promise<string>>()

/** SVG of a drill snippet. Thumbnails (`thumbnail`) are cropped to their
 * staves and kept for the visit. */
export function engraved(
  notation: NotationRenderer,
  mei: string,
  thumbnail = false,
): Promise<string> {
  if (!thumbnail) return notation.snippet(mei)
  let svg = cache.get(mei)
  if (!svg) {
    svg = notation.snippet(mei).then(staffWindow)
    svg.catch(() => cache.delete(mei))
    cache.set(mei, svg)
  }
  return svg
}
