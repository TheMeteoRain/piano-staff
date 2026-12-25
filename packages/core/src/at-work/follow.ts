// How far Maestro at work's picture has come (FEATURES.md › Maestro at
// work): it follows the real reading and never passes it. The symbols gather
// once the music is found; then pages are written one after another at the
// reading's own pace, or, when the reading is ahead, as fast as looks calm,
// so the picture is done a second or two after the reading however many
// photos there are. A view opened mid-reading starts where the reading is.
import type { ReadingProgress } from '../ports/photo-reader'
import { marksFor } from './stack'

/** the most papers the view draws; more photos share them */
export const MOST_PAGES = 6
/** the part of a page's turn that writes it; the rest slides it to the back */
const WRITE = 0.8
/** the symbols gather onto the staves (ms) */
const GATHER = 700
/** behind the reading: the gap closes over EASE seconds, between SLOW and
 * FAST pages a second */
const EASE = 0.45
const SLOW = 0.5
const FAST = 5

export interface Picture {
  step: 'finding' | 'writing' | 'ready'
  pages: number
  /** the page being written, how much of it is, and how far it has slid to
   * the back (0–1); the last page never slides */
  page: number
  written: number
  slide: number
  /** the symbols: 0 scrambled over the page, 1 on their staves */
  gather: number
  /** since when the caret waits for the reading (ms) */
  still?: number
  /** since when every page is written and the reading is done (ms) */
  ready?: number
  /** the measures to look at (0–3) on each of the last page's 4 lines */
  marks: number[][]
}

const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v))

/** How much of the reading's lines is written (0–1). A line's length isn't
 * known before its end, so one being read never counts as whole. */
export function writtenShare({ seen = [] }: Pick<ReadingProgress, 'seen'>): number {
  const lines = seen.flatMap((p) => p.lines)
  return lines.length
    ? lines.reduce((sum, l) => sum + (l.done ? 1 : l.measures / (l.measures + 2)), 0) / lines.length
    : 0
}

/** `fresh`: the view opened as the reading started. */
export function followReading(photos: number, fresh = false) {
  const pages = clamp(photos, 1, MOST_PAGES)
  let found = false
  let done = false
  let target = 0
  let at = 0
  let gather = 0
  let still: number | undefined
  let ready: number | undefined
  let marks: number[][] = []
  let last: number | undefined

  return {
    report(progress: ReadingProgress) {
      const first = !found && last === undefined
      const { step } = progress
      found ||= step !== 'photos' && step !== 'lines'
      if (!found) return
      done ||= step === 'ready'
      const share = step === 'checking' || step === 'ready' ? 1 : writtenShare(progress)
      const whole = Math.floor(share * pages + 1e-9)
      target = Math.max(target, whole >= pages ? pages : whole + (share * pages - whole) * WRITE)
      if (done) {
        const lines = (progress.seen ?? []).flatMap((p) => p.lines).filter((l) => !l.repeated)
        const measures = lines.reduce((sum, l) => sum + l.measures, 0)
        marks = marksFor(measures ? lines.reduce((sum, l) => sum + (l.off?.length ?? 0), 0) / measures : 0)
      }
      // opened mid-reading: what came before stands, without playing
      if (first && !fresh) {
        gather = 1
        at = target
        if (done) ready = -Infinity
      }
    },
    /** The picture at `now` (ms). */
    frame(now: number): Picture {
      // a tab that slept goes on from where it was
      const dt = clamp((now - (last ?? now)) / 1000, 0, 0.05)
      last = now
      if (found && gather < 1) gather = Math.min(1, gather + (dt * 1000) / GATHER)
      else if (at < target) {
        at = Math.min(target, at + clamp((target - at) / EASE, SLOW, FAST) * dt)
        still = undefined
      }
      if (gather === 1 && at >= target) {
        still ??= now
        if (done) ready ??= now
      }
      const page = Math.min(pages - 1, Math.floor(at))
      const turn = at - page
      return {
        step: ready !== undefined ? 'ready' : gather > 0 ? 'writing' : 'finding',
        pages,
        page,
        written: clamp(turn / WRITE),
        slide: page === pages - 1 ? 0 : clamp((turn - WRITE) / (1 - WRITE)),
        gather,
        ...(still !== undefined ? { still } : {}),
        ...(ready !== undefined ? { ready } : {}),
        marks: ready !== undefined ? marks : [],
      }
    },
  }
}
