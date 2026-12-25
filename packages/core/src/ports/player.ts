import type { Part, PlaybackScore } from '../score'

export interface LoopRange {
  startMs: number
  endMs: number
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
  /** Clicks every beat, accenting the first beat of each bar. */
  setMetronome(on: boolean): void
  /** Clicks `beats` beats `beatMs` apart in real time from now, the first
   * accented, heard while the metronome is on (the lead-in's count-in);
   * play, pause, stop and seek drop the clicks still to come. */
  countIn(beats: number, beatMs: number): void
  /** Off silences every note of the piece; the metronome keeps sounding. */
  setAppSound(on: boolean): void
  /** Current playhead, read from the audio clock. */
  position(): number
  playing(): boolean
}
