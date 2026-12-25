import {
  loopLabel,
  type LoadedScore,
  type LoopBars,
  type Measure,
} from '@piano-staff/core'

/** A bar on the page, relative to the element the pages are in: its staves
 * (with some room above and below) from where its music starts (after the
 * clef and key on a line's first bar) to its end. */
export interface BarBox {
  x: number
  y: number
  w: number
  h: number
  /** the first bar on its line */
  first: boolean
  /** which line of music it is on, counted through the engraving: bars on
   * two pages side by side can share a height but never a line */
  line: number
  /** the left and right edges of the page it is on, where pages sit side
   * by side */
  page?: { left: number; right: number }
  /** the top of everything engraved on its line (a tempo, slurs, notes
   * high above the staff) */
  inkTop: number
}

/** Where the playhead is at a time: a note starting, or a bar starting. */
interface Anchor {
  timeMs: number
  x: number
  bar: BarBox
}

export interface SheetGeometry {
  bars: Map<string, BarBox>
  anchors: Anchor[]
}

const center = (r: DOMRect, origin: DOMRect) =>
  r.left + r.width / 2 - origin.left

/**
 * Reads where the engraved score's bars and notes sit, once the pages are
 * on the page (a browser or the score WebView). The playhead passes through
 * every note as it starts and every bar as it starts, so it is on the note
 * that sounds and moves on smoothly between them; without a loaded score
 * (the editor's engraving has no timing) there are only the bars.
 */
export function measureSheet(
  root: Element,
  score?: LoadedScore,
): SheetGeometry {
  const origin = root.getBoundingClientRect()
  const bars = new Map<string, BarBox>()
  let lastSystem: Element | null = null
  let line = -1
  for (const bar of root.querySelectorAll<SVGGElement>('g.measure')) {
    const lines = [...bar.querySelectorAll('g.staff > path')].map((l) =>
      l.getBoundingClientRect(),
    )
    if (lines.length === 0) continue
    const r = bar.getBoundingClientRect()
    const top = Math.min(...lines.map((l) => l.top))
    const bottom = Math.max(...lines.map((l) => l.bottom))
    const system = bar.closest('g.system')
    const first = system !== lastSystem
    lastSystem = system
    if (first) line++
    const inkTop = (system ?? bar).getBoundingClientRect().top - origin.top
    const event = bar.querySelector('.note, .rest, .mRest, .chord')
    const left =
      first && event ? event.getBoundingClientRect().left - 16 : r.left
    // the staff lines end at the barline; text over the bar (a tempo, a
    // lyric) can reach past it
    const right = Math.max(...lines.map((l) => l.right))
    const sheet = bar.closest('.score-page')?.getBoundingClientRect()
    bars.set(bar.id, {
      x: left - origin.left,
      y: top - origin.top - 14,
      w: right - left,
      h: bottom - top + 28,
      first,
      line,
      inkTop,
      page: sheet && {
        left: sheet.left - origin.left,
        right: sheet.right - origin.left,
      },
    })
  }

  if (!score) return { bars, anchors: [] }
  const doc = root.ownerDocument
  const anchors: Anchor[] = []
  const measures = score.playback.measures
  measures.forEach((m, i) => {
    const bar = bars.get(m.id)
    const event = doc
      .getElementById(m.id)
      ?.querySelector('.note, .rest, .mRest')
    if (bar && event)
      anchors.push({
        timeMs: m.startMs,
        x: center(event.getBoundingClientRect(), origin),
        bar,
      })
    // the next bar is on a page not shown: the playhead runs to this bar's
    // end as the next one starts
    const next = measures[i + 1]
    if (bar && next && !bars.has(next.id))
      anchors.push({ timeMs: next.startMs, x: bar.x + bar.w - 6, bar })
  })
  for (const onset of score.onsets) {
    const heads = onset.notes
      .map((id) => doc.getElementById(id))
      .filter((n): n is HTMLElement => n !== null)
    const note = heads[0]
    const bar = note && bars.get(note.closest('g.measure')?.id ?? '')
    if (!bar) continue
    const x = Math.min(
      ...heads.map((n) =>
        center(
          (n.querySelector('.notehead') ?? n).getBoundingClientRect(),
          origin,
        ),
      ),
    )
    anchors.push({ timeMs: onset.timeMs, x, bar })
  }
  anchors.sort((a, b) => a.timeMs - b.timeMs)
  // a note starting with its bar is the bar's anchor
  const unique = anchors.filter(
    (a, i) => i === anchors.length - 1 || anchors[i + 1]!.timeMs !== a.timeMs,
  )
  const last = score.playback.measures.at(-1)
  const lastBar = last && bars.get(last.id)
  if (lastBar)
    unique.push({
      timeMs: score.playback.durationMs,
      x: lastBar.x + lastBar.w - 6,
      bar: lastBar,
    })
  return { bars, anchors: unique }
}

// how fast the playhead goes from anchor i to the next, in px per ms, when
// that one is further on the same line
function slope(anchors: Anchor[], i: number): number | undefined {
  const a = anchors[i]
  const b = anchors[i + 1]
  if (!a || !b || b.timeMs <= a.timeMs) return undefined
  if (b.bar.line !== a.bar.line || b.x < a.x) return undefined
  return (b.x - a.x) / (b.timeMs - a.timeMs)
}

// the playhead's speed as it passes anchor i: between the speeds before and
// after it (their harmonic mean, which never overshoots a note), so it
// changes speed smoothly instead of at each note
function speedAt(anchors: Anchor[], i: number): number {
  const before = slope(anchors, i - 1)
  const after = slope(anchors, i)
  if (before === undefined) return after ?? 0
  if (after === undefined) return before
  return before > 0 && after > 0 ? (2 * before * after) / (before + after) : 0
}

/** Where to draw the playhead at a time: on each note as it starts, and
 * between notes on a smooth curve through them (a monotone cubic), so it
 * reaches every note as it sounds without changing speed abruptly; on to
 * the end of the bar when the next note is on the next line or back at a
 * repeat's start. */
export function playheadAt(geometry: SheetGeometry, timeMs: number) {
  const { anchors } = geometry
  if (anchors.length === 0) return undefined
  let lo = 0
  let hi = anchors.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (anchors[mid]!.timeMs <= timeMs) lo = mid
    else hi = mid - 1
  }
  const a = anchors[lo]!
  const b = anchors[lo + 1]
  let x = a.x
  if (b && b.timeMs > a.timeMs) {
    const span = b.timeMs - a.timeMs
    const t = Math.min(1, Math.max(0, (timeMs - a.timeMs) / span))
    if (slope(anchors, lo) === undefined) {
      x = a.x + (a.bar.x + a.bar.w - 6 - a.x) * t
    } else {
      // cubic Hermite from a to b with the speeds at both
      const t2 = t * t
      const t3 = t2 * t
      x =
        (2 * t3 - 3 * t2 + 1) * a.x +
        (t3 - 2 * t2 + t) * span * speedAt(anchors, lo) +
        (-2 * t3 + 3 * t2) * b.x +
        (t3 - t2) * span * speedAt(anchors, lo + 1)
    }
  }
  return { x, y: a.bar.y, h: a.bar.h }
}

// how far a height on the page is from a bar's staves (0 inside them)
const below = (box: BarBox, y: number) =>
  Math.max(0, box.y - y, y - (box.y + box.h))

// the item with the smallest distance; on a tie, the first
function nearest<T>(items: T[], distance: (item: T) => number) {
  let best: T | undefined
  let least = Infinity
  for (const item of items) {
    const d = distance(item)
    if (d < least) [best, least] = [item, d]
  }
  return best
}

// the boxes on the line of music nearest to a point, on the page it is
// over when pages sit side by side
function lineAt(boxes: BarBox[], x: number, y: number) {
  const over = boxes.filter(
    (b) => !b.page || (x >= b.page.left && x <= b.page.right),
  )
  const line = nearest(over.length ? over : boxes, (b) => below(b, y))
  return line ? boxes.filter((b) => b.line === line.line) : []
}

/** The time to put the playhead at for a point on the page (the inverse of
 * playheadAt): the note or bar start nearest to it on the line of music
 * nearest to it, so the playhead always lands on music. A bar played more
 * than once (a repeat) gives the time nearest to `nearMs`. The end of the
 * piece (the last anchor) is never picked. */
export function timeAt(
  geometry: SheetGeometry,
  x: number,
  y: number,
  nearMs = 0,
): number | undefined {
  const anchors = geometry.anchors.slice(0, -1)
  const line = lineAt(
    anchors.map((a) => a.bar),
    x,
    y,
  )
  const onLine = anchors.filter((a) => line.includes(a.bar))
  return nearest(
    onLine,
    // a pixel apart counts as the same place; then the nearest in time
    (a) => Math.round(Math.abs(a.x - x)) + Math.abs(a.timeMs - nearMs) / 1e9,
  )?.timeMs
}

/** The bar (Measure.index) at a point on the page: on the line of music
 * nearest to it, the bar it is in or nearest to. A bar played more than
 * once (a repeat) gives the index nearest to `nearIndex`. */
export function barIndexAt(
  geometry: SheetGeometry,
  measures: Measure[],
  x: number,
  y: number,
  nearIndex = 1,
): number | undefined {
  const line = lineAt([...geometry.bars.values()], x, y)
  const box = nearest(line, (b) => Math.max(0, b.x - x, x - (b.x + b.w)))
  const id = [...geometry.bars].find(([, b]) => b === box)?.[0]
  return nearest(
    measures.filter((m) => m.id === id),
    (m) => Math.abs(m.index - nearIndex),
  )?.index
}

/** The loop's bands, one per line of music, and its label. */
export function loopRows(
  geometry: SheetGeometry,
  score: LoadedScore,
  loop: LoopBars,
) {
  // `top`: where the loop's bracket goes, above everything on the line
  const rows: {
    x: number
    y: number
    w: number
    h: number
    top: number
    line: number
  }[] = []
  for (let i = loop.from; i <= loop.to; i++) {
    const box = geometry.bars.get(score.playback.measures[i - 1]!.id)
    if (!box) continue
    const row = rows.find((r) => r.line === box.line)
    if (row) {
      row.w = box.x + box.w - row.x
      row.top = Math.min(row.top, box.inkTop)
    } else
      rows.push({
        x: box.x,
        y: box.y,
        w: box.w,
        h: box.h,
        top: Math.min(box.y, box.inkTop),
        line: box.line,
      })
  }
  return { rows, label: loopLabel(score.playback, loop) }
}

/** A staff's lines in a bar, relative to the element the pages are in:
 * the top line's height, the distance between lines, and where the lines
 * start and end. */
export interface StaffLines {
  staff: number
  top: number
  space: number
  left: number
  right: number
}

/** Each staff's lines in an engraved bar (by its element id), once the
 * pages are on the page. */
export function staffLinesAt(root: Element, barId: string): StaffLines[] {
  const origin = root.getBoundingClientRect()
  const bar = root.ownerDocument.getElementById(barId)
  if (!bar) return []
  return [...bar.querySelectorAll('g.staff')].flatMap((staff) => {
    const lines = [...staff.children]
      .filter((c) => c.tagName === 'path')
      .map((c) => c.getBoundingClientRect())
    if (lines.length < 2) return []
    const ys = lines.map((l) => l.top + l.height / 2 - origin.top)
    const top = Math.min(...ys)
    return [
      {
        staff: Number(staff.getAttribute('data-n')),
        top,
        space: (Math.max(...ys) - top) / (lines.length - 1),
        left: Math.min(...lines.map((l) => l.left)) - origin.left,
        right: Math.max(...lines.map((l) => l.right)) - origin.left,
      },
    ]
  })
}

/** A note or rest on the page: a note's box is its notehead's. */
export interface EventBox {
  id: string
  staff: number
  voice: number
  x: number
  y: number
  w: number
  h: number
}

/** The notes and rests of an engraved bar (by its element id) with their
 * staff and voice, relative to the element the pages are in. A hidden rest
 * has no box and is left out. */
export function eventBoxes(root: Element, barId: string): EventBox[] {
  const origin = root.getBoundingClientRect()
  const bar = root.ownerDocument.getElementById(barId)
  if (!bar) return []
  return [...bar.querySelectorAll('g.note, g.rest, g.mRest')].flatMap(
    (event) => {
      const r = (
        event.querySelector('.notehead') ?? event
      ).getBoundingClientRect()
      if (r.width === 0 && r.height === 0) return []
      return [
        {
          id: event.id,
          staff: Number(event.closest('g.staff')?.getAttribute('data-n')),
          voice: Number(event.closest('g.layer')?.getAttribute('data-n')),
          x: r.left - origin.left,
          y: r.top - origin.top,
          w: r.width,
          h: r.height,
        },
      ]
    },
  )
}
