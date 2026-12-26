import type { LoopRange, Metronome, Part, PlaybackScore, Player } from '@piano-staff/core'

export interface FakePlayer extends Player {
  /** Moves the clock forward by `ms` of real time while playing. */
  advance(ms: number): void
  readonly muted: ReadonlySet<Part>
  readonly metronome: Metronome
  readonly tempo: number
  readonly appSound: boolean
  /** the last count-in asked for, dropped by play, pause, stop and seek */
  readonly counting:
    { beats: number; beatMs: number; sinceMs?: number } | undefined
}

/** Player with a manual clock and no sound. Loops and tempo behave like the
 * real one so features can be tested without audio. */
export function fakePlayer(): FakePlayer {
  let score: PlaybackScore | undefined
  let at = 0
  let isPlaying = false
  let loop: LoopRange | null = null
  let tempo = 1
  let metronome: Metronome = 'off'
  let appSound = true
  let counting: FakePlayer['counting']
  const muted = new Set<Part>()
  return {
    async load(s) {
      score = s
      at = 0
      isPlaying = false
    },
    play(fromMs) {
      if (!score) return
      if (fromMs !== undefined) at = fromMs
      isPlaying = true
      counting = undefined
    },
    pause() {
      isPlaying = false
      counting = undefined
    },
    stop() {
      isPlaying = false
      at = 0
      counting = undefined
    },
    seek(timeMs) {
      at = timeMs
      counting = undefined
    },
    countIn: (beats, beatMs, sinceMs) =>
      void (counting = { beats, beatMs, ...(sinceMs && { sinceMs }) }),
    setTempo: (factor) => void (tempo = factor),
    setLoop: (range) => void (loop = range),
    setMuted: (part, on) => void (on ? muted.add(part) : muted.delete(part)),
    setMetronome: (clicks) => void (metronome = clicks),
    setAppSound: (on) => void (appSound = on),
    position: () => at,
    playing: () => isPlaying,
    advance(ms) {
      if (!isPlaying || !score) return
      // a loop goes back only for playback that reaches its end from inside
      // or before it; after it, playback goes on
      const before = at
      at += ms * tempo
      if (loop?.once && before < loop.endMs && at >= loop.endMs) {
        at = 0
        isPlaying = false
      } else if (loop && before < loop.endMs && at >= loop.endMs)
        at = loop.startMs + ((at - loop.startMs) % (loop.endMs - loop.startMs))
      if (at >= score.durationMs) {
        at = 0
        isPlaying = false
      }
    },
    get muted() {
      return muted
    },
    get metronome() {
      return metronome
    },
    get tempo() {
      return tempo
    },
    get appSound() {
      return appSound
    },
    get counting() {
      return counting
    },
  }
}
