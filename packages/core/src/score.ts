/** Which part of the score a note belongs to. A grand staff gives the right
 * hand (upper staff) and left hand (lower staff); every other staff, such as a
 * singer's line, is "other". */
export type Part = 'rh' | 'lh' | 'other'

/** One sounding note, with the sustain pedal already applied to its length. */
export interface PlaybackNote {
  timeMs: number
  durationMs: number
  /** how long the key is held: the written length, without the pedal */
  keyMs: number
  pitch: number
  /** the note as the score writes it ("A♭4"), when the engraving names it */
  name?: string
  velocity: number
  part: Part
  /** of a rolled chord's note: when the chord begins */
  chordMs?: number
}

export interface Measure {
  /** 1-based bar number in playing order (repeats are played out) */
  index: number
  startMs: number
  /** the bar's element id in the engraving (a repeated bar shares it) */
  id: string
  /** the bar number written in the score */
  label: string
}

export interface Beat {
  timeMs: number
  /** first beat of a bar (a pickup has none) */
  downbeat: boolean
  /** its length up to the next beat, in quarter notes; 1 unless said */
  quarters?: number
  /** how many parts the metronome's smallest clicks divide it in: two
   * unless said, three in a compound metre (6/8), one where it is cut short */
  parts?: number
}

/** The note the score counts its tempo in, from a time on (in playing
 * order): its length in quarter notes (1.5 is a dotted quarter). */
export interface BeatUnit {
  timeMs: number
  quarters: number
}

/** Everything needed to play a score and follow it on the page. */
export interface PlaybackScore {
  notes: PlaybackNote[]
  measures: Measure[]
  /** the beats of the time signature, for the metronome and the tempo */
  beats: Beat[]
  /** the beat unit of each stretch of the score; none counts quarters */
  beatUnits?: BeatUnit[]
  durationMs: number
}

export interface LoadedScore {
  title: string
  composer: string
  /** the key the score starts in ("D major"), or the two keys its signature
   * stands for when the score names no mode ("F major or D minor") */
  key?: string
  /** the time signature the score starts in ("3/4") */
  meter?: string
  pageCount: number
  /** the part of each staff, in staff order (staff n is parts[n - 1]) */
  parts: Part[]
  /** when notes start, in playing order, with the ids of the engraved notes
   * (a repeat played again names the same notes): where the playhead is on
   * the page */
  onsets: Onset[]
  playback: PlaybackScore
}

export interface Onset {
  timeMs: number
  notes: string[]
  /** when the chord begins, by id, for the notes of a rolled chord */
  rolled?: Record<string, number>
}

export type Layout = 'page' | 'continuous'

/** The area a score is engraved for, in CSS pixels, and the zoom: at 1 a
 * staff space is STAFF_SPACE_PX. Page layout breaks the score into pages
 * that fit the area; continuous puts it on one system. */
export interface PageView {
  width: number
  height: number
  zoom: number
  /** number the first bar of each line (the default) or every bar */
  barNumbers?: 'lines' | 'every'
  /** the pages are sheets of paper: none may be taller than `height` */
  sheets?: boolean
}

export const STAFF_SPACE_PX = 9.5

/** A printed page, A4 and Letter alike: the area inside 12 mm margins
 * (186 × 255 mm at 96 dpi) at a printed staff space of about 1.75 mm. */
export const PAPER_VIEW: PageView = { width: 703, height: 964, zoom: 0.7, sheets: true }

/** A view no larger than a printed page at the same staff space, so each
 * line holds the bars it holds on paper however wide the screen is. */
export function onPaper(view: PageView): PageView {
  const scale = view.zoom / PAPER_VIEW.zoom
  return {
    ...view,
    width: Math.min(view.width, Math.round(PAPER_VIEW.width * scale)),
    height: Math.min(view.height, Math.round(PAPER_VIEW.height * scale)),
  }
}

/** The start of a score to listen to: its notes and beats before `ms`, the
 * notes held over cut off there. */
export function clip(score: PlaybackScore, ms: number): PlaybackScore {
  const durationMs = Math.min(score.durationMs, ms)
  return {
    ...score,
    durationMs,
    notes: score.notes
      .filter((n) => n.timeMs < durationMs)
      .map((n) => ({ ...n, durationMs: Math.min(n.durationMs, durationMs - n.timeMs) })),
    beats: score.beats.filter((b) => b.timeMs < durationMs),
  }
}
