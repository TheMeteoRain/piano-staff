// The music the Maestro at work illustration draws: lines of four measures
// of a minuet in G, 3/4, laid out as shapes (staff lines, Bravura glyphs,
// stems, beams and barlines) so the view can fade each measure in on its own.
import { GLYPHS } from './minuet-glyphs'

/** [staff step from E4 = 0, beats] per note, by measure; F is sharp by the key */
const MINUET: [number, number][][] = [
  [[6, 1], [2, 0.5], [3, 0.5], [4, 0.5], [5, 0.5]],
  [[6, 1], [2, 1], [2, 1]],
  [[7, 1], [5, 0.5], [6, 0.5], [7, 0.5], [8, 0.5]],
  [[9, 1], [2, 1], [2, 1]],
  [[5, 1], [6, 0.5], [5, 0.5], [4, 0.5], [3, 0.5]],
  [[4, 1], [5, 0.5], [4, 0.5], [3, 0.5], [2, 0.5]],
  [[1, 1], [2, 0.5], [3, 0.5], [4, 0.5], [2, 0.5]],
  [[3, 3]],
]

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** A glyph placed on its baseline: draw `d` at (x, y), scaled by k, y up. */
export interface Glyph {
  d: string
  x: number
  y: number
  k: number
}

export interface Measure {
  heads: Glyph[]
  /** stems, beams, barlines */
  boxes: Box[]
}

export interface System {
  height: number
  /** where the prefix ends and the measures begin */
  start: number
  /** each measure's width */
  measure: number
  staff: Box[]
  /** the opening barline, clef, key and time */
  prefix: Glyph[]
  open: Box
  measures: Measure[]
}

interface Placed {
  p: number
  d: number
  beat: number
  x: number
  up?: boolean
  end?: number
  pair?: number
  pairOf?: number
}

/** One line of the minuet: `ms` the minuet's measures (0–7), `s` the staff
 * space and `w` the width, in px; the last line of the piece ends `final`. */
export function system(ms: number[], s: number, w: number, final = false): System {
  const top = 3.2 * s
  const y = (p: number) => top + 4 * s - (p * s) / 2
  const k = (4 * s) / 1000
  const glyph = (d: string, x: number, at: number): Glyph => ({ d, x, y: at, k })
  const staff = Array.from({ length: 5 }, (_, i) => ({ x: 0, y: top + i * s - 0.06 * s, w, h: 0.12 * s }))
  const prefix = [
    glyph(GLYPHS.gClef, 0.6 * s, y(2)),
    glyph(GLYPHS.accidentalSharp, 3.5 * s, y(8)),
    glyph(GLYPHS.timeSig3, 5.1 * s, y(6)),
    glyph(GLYPHS.timeSig4, 5.1 * s, y(2)),
  ]
  const start = 7.6 * s
  const mw = (w - start) / ms.length
  const measures = ms.map((mi, j): Measure => {
    const mx = start + j * mw
    const inner = mw - 2.6 * s
    let beat = 0
    const pos = MINUET[mi]!.map(([p, d]): Placed => {
      const n = { p, d, beat, x: mx + 1.3 * s + (beat / 3) * inner }
      beat += d
      return n
    })
    // eighths beamed in pairs, a pair a beat
    pos.forEach((n, q) => {
      const next = pos[q + 1]
      if (n.d === 0.5 && next?.d === 0.5 && n.beat % 1 === 0) {
        n.pair = q + 1
        next.pairOf = q
      }
    })
    const boxes: Box[] = []
    pos.forEach((n) => {
      if (n.pairOf !== undefined) return
      const group = n.pair !== undefined ? [n, pos[n.pair]!] : [n]
      const up = group.reduce((a, g) => a + g.p, 0) / group.length < 4
      const ys = group.map((g) => y(g.p))
      const end = up ? Math.min(...ys) - 3.5 * s : Math.max(...ys) + 3.5 * s
      for (const g of group) {
        g.up = up
        g.end = group.length > 1 ? end : up ? y(g.p) - 3.5 * s : y(g.p) + 3.5 * s
      }
      if (group.length > 1) {
        const sx = (g: Placed) => (up ? g.x + 1.18 * s - 0.06 * s : g.x + 0.06 * s)
        const [a, b] = [sx(group[0]!), sx(group[1]!)]
        boxes.push({ x: a - 0.06 * s, y: up ? end : end - 0.5 * s, w: b - a + 0.12 * s, h: 0.5 * s })
      }
    })
    const heads: Glyph[] = []
    for (const n of pos) {
      const ny = y(n.p)
      heads.push(glyph(n.d === 3 ? GLYPHS.noteheadHalf : GLYPHS.noteheadBlack, n.x, ny))
      if (n.d === 3) heads.push(glyph(GLYPHS.augmentationDot, n.x + 1.6 * s, ny))
      boxes.push({
        x: n.up ? n.x + 1.18 * s - 0.12 * s : n.x,
        y: Math.min(ny, n.end!) + (n.up ? 0 : 0.2 * s),
        w: 0.12 * s,
        h: Math.abs(n.end! - ny) - 0.2 * s,
      })
    }
    const bx = mx + mw
    if (final && j === ms.length - 1)
      boxes.push({ x: bx - 0.95 * s, y: top, w: 0.16 * s, h: 4 * s }, { x: bx - 0.5 * s, y: top, w: 0.5 * s, h: 4 * s })
    else boxes.push({ x: bx - 0.16 * s, y: top, w: 0.16 * s, h: 4 * s })
    return { heads, boxes }
  })
  return {
    height: top + 7.4 * s,
    start,
    measure: mw,
    staff,
    prefix,
    open: { x: 0, y: top, w: 0.16 * s, h: 4 * s },
    measures,
  }
}
