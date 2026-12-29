import type { Part, PlaybackScore } from '../score'

/** What the metronome clicks on: each measure's first beat, every other
 * beat, every beat, or every half beat too. */
export type Metronome = 'off' | 'measure' | 'two' | 'beat' | 'half'

export interface LoopRange {
  startMs: number
  endMs: number
  /** playback stops at the end instead of going back, and nothing after it
   * sounds: the session starts the next round itself */
  once?: boolean
}

/** Plays a loaded score. Times are in score milliseconds at normal tempo. */
export interface Player {
  load(score: PlaybackScore): Promise<void>
  play(fromMs?: number): void
  pause(): void
  stop(): void
  seek(timeMs: number): void
  /** 1 = written tempo, 0.5 = half speed */
  setTempo(factor: number): void
  setLoop(range: LoopRange | null): void
  setMuted(part: Part, muted: boolean): void
  /** The first beat of each bar is accented, half beats are softer. */
  setMetronome(clicks: Metronome): void
  /** Clicks `beats` beats `beatMs` apart in real time from now, the first
   * accented, heard while the metronome is on (the lead-in's count-in),
   * joined `sinceMs` (real time) after its first beat;
   * play, pause, stop and seek drop the clicks still to come. */
  countIn(beats: number, beatMs: number, sinceMs?: number): void
  /** Off silences every note of the piece; the metronome keeps sounding. */
  setAppSound(on: boolean): void
  /** Holds the playhead back this many real milliseconds more than the system
   * says the sound takes to be heard.
   * shortcut: web and desktop only, add to the phone app's player when its
   * screen offers it */
  setSoundDelay?(ms: number): void
  /** How late the system says the sound output is, in real milliseconds, or
   * undefined before anything has played. */
  reportedDelay?(): number | undefined
  /** Clicks every `beatMs` until stopped, for finding the sound delay, or
   * undefined before a score is loaded. `heardMs` is the time since the first
   * click as the system says it is heard now, without the set delay (negative
   * before it). */
  clickTrack?(beatMs: number): { heardMs(): number; stop(): void } | undefined
  /** Current playhead, read from the audio clock. */
  position(): number
  playing(): boolean
}
