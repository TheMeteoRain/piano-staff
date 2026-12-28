import type { LoopBars } from '../practice'
import type { Layout, LoadedScore } from '../score'
import type { Player } from './player'

/** How a score surface draws the score. */
export interface SurfaceOptions {
  layout: Layout
  /** in Page layout, the pages as they print, each on a sheet of its own */
  paper: boolean
  /** 1 = a staff space of STAFF_SPACE_PX */
  zoom: number
  /** the zoom a printed page fits the width at */
  defaultZoom: number
  /** room the app's own bars cover at the top and the bottom, in points */
  top: number
  bottom: number
  /** notation in the dark theme's colours (Match theme in dark mode) */
  dark: boolean
  /** notation on white paper (The White Paper Rule) */
  whitePaper: boolean
  /** number the first bar of each line (the default) or every bar */
  barNumbers?: 'lines' | 'every'
}

/** What the surface draws over the score. */
export interface SurfaceMarks {
  loop: LoopBars | null
  /** the hand that isn't the learner's to play */
  faded: { rh: boolean; lh: boolean }
  /** wait mode: when the notes playback waits for start, or null */
  waitingMs: number | null
}

/** What the learner did on the music: a double tap on a measure, the playhead
 * dragged, a loop drawn after a long press or resized by its ends. */
export type SheetGesture =
  /** to the start of a measure (Measure.index) */
  | { kind: 'seek-bar'; bar: number }
  /** the playhead was grabbed; it moves silently until let go */
  | { kind: 'scrub-start' }
  | { kind: 'scrub'; timeMs: number }
  | { kind: 'scrub-end' }
  /** the loop to set, or null to stop looping */
  | { kind: 'loop'; loop: LoopBars | null }
  /** the loop a long press is drawing, or null once let go */
  | { kind: 'drawing'; label: string | null }

/**
 * A score engraved, drawn and played in one place the app cannot draw
 * notation itself: the phone's score WebView. It keeps the playhead on the
 * page in step with its own player, and follows it while the music plays.
 */
export interface ScoreSurface {
  /** Engraves the score into the surface and resolves to it. */
  open(file: ArrayBuffer, options: SurfaceOptions): Promise<LoadedScore>
  /** Draws the open score again with new options. */
  setOptions(options: SurfaceOptions): Promise<void>
  /** The loop, the faded hand and the notes waited for to show. */
  setMarks(marks: SurfaceMarks): void
  /** Follows the playhead again after the learner scrolled the score away
   * from it. */
  follow(): void
  /** Whether the next tap puts the playhead on its measure ('seek-bar'). */
  setPlacing(on: boolean): void
  /** Stops the player and takes the score away, for the next one. */
  close(): void
  /** The player that plays this score inside the surface. */
  readonly player: Player
}
