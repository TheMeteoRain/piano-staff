import type {
  Metronome,
  LoadedScore,
  LoopRange,
  Part,
  PlaybackScore,
  Player,
  ScoreSurface,
} from '@piano-staff/core'
import { base64, scoreWebView, type ScriptRunner } from './score-webview-host'

// while playing, the clock is read from the WebView this often
const SYNC_MS = 250

// one WebView's page serves one visit of Practice after another
let visits = 0

/**
 * The practice score in a visible score WebView (score-webview/practice.ts):
 * engraved and drawn there, and played there by smplr from the bundled
 * samples. The app's view attaches the WebView once its page has loaded.
 *
 * The Player port reads the playhead synchronously, but the WebView answers
 * through its bridge, so the position is kept here: from the last reading,
 * moved on by the time since at the tempo (and wrapped in the loop), and
 * read again from the WebView four times a second while it plays.
 */
export function webViewScoreSurface(): ScoreSurface & {
  attach(view: ScriptRunner): void
} {
  const view = scoreWebView()
  const visit = ++visits
  let at = 0
  let since = 0
  let playing = false
  let tempo = 1
  let loop: LoopRange | null = null
  let duration = 0
  let soundDelay = 0
  let reading = false

  const anchor = (positionMs: number) => {
    at = positionMs
    since = Date.now()
  }
  const send = (method: string, ...args: unknown[]) => {
    view.call(`player.${method}`, ...args).catch((error: unknown) => {
      console.warn(`Score WebView: player.${method} failed`, error)
    })
  }

  // reads the clock again while playing, until playback stops
  async function sync() {
    if (!playing || reading) return
    reading = true
    const asked = Date.now()
    try {
      const state = await view.call<{ position: number; playing: boolean }>(
        'player.state',
      )
      // the answer is half a round trip old
      if (playing) {
        anchor(state.position + ((Date.now() - asked) / 2) * tempo)
        playing = state.playing
      }
    } catch {
      // the WebView is gone: the clock stays where it was
      playing = false
    } finally {
      reading = false
    }
    if (playing) setTimeout(sync, untilSync())
  }
  // sooner near the end of a loop's round, which the session waits for
  const untilSync = () =>
    loop?.once && at < loop.endMs
      ? Math.min(SYNC_MS, Math.max(20, (loop.endMs - player.position()) / tempo))
      : SYNC_MS

  const player: Player = {
    async load(score: PlaybackScore) {
      duration = score.durationMs
      anchor(0)
      playing = false
      await view.call('player.load', score)
    },
    play(fromMs?: number) {
      if (fromMs !== undefined) anchor(fromMs)
      else anchor(at)
      // the playhead waits for the sound
      since += soundDelay
      playing = true
      send('play', fromMs)
      setTimeout(sync, untilSync())
    },
    pause() {
      anchor(player.position())
      playing = false
      send('pause')
    },
    stop() {
      anchor(0)
      playing = false
      send('stop')
    },
    seek(timeMs: number) {
      anchor(timeMs)
      send('seek', timeMs)
    },
    setTempo(factor: number) {
      anchor(player.position())
      tempo = factor
      send('setTempo', factor)
    },
    setLoop(range: LoopRange | null) {
      loop = range
      send('setLoop', range)
    },
    setMuted: (part: Part, muted: boolean) => send('setMuted', part, muted),
    setMetronome: (clicks: Metronome) => send('setMetronome', clicks),
    setAppSound: (on: boolean) => send('setAppSound', on),
    setSoundDelay(ms: number) {
      soundDelay = ms
      send('setSoundDelay', ms)
    },
    countIn: (...count) => send('countIn', ...count),
    position() {
      if (!playing) return at
      let p = at + Math.max(0, Date.now() - since) * tempo
      // started after the loop, it plays on
      if (loop && at < loop.endMs && p >= loop.endMs) {
        // a round played once ends there, once the WebView says so
        if (loop.once) return loop.endMs - 1
        p = loop.startMs + ((p - loop.startMs) % (loop.endMs - loop.startMs))
      }
      return Math.min(p, duration)
    },
    playing: () => playing,
  }

  return {
    attach: view.attach,
    player,
    open: (file, options) =>
      view.call<LoadedScore>('practice.open', base64(file), options, visit),
    setOptions: (options) => view.call('practice.options', options),
    setMarks: (marks) =>
      void view.call('practice.marks', marks).catch(() => undefined),
    follow: () => void view.call('practice.follow').catch(() => undefined),
    setPlacing: (on) =>
      void view.call('practice.placing', on).catch(() => undefined),
    close() {
      anchor(0)
      playing = false
      void view.call('practice.close', visit).catch(() => undefined)
    },
  }
}
