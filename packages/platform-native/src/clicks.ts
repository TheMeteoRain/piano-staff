import type { ScoreWebView } from './score-webview-host'

/** the reported delay settles over its first readings */
const READ_MS = 500

export interface ClickTrack {
  /** how long ago the first click was heard, as far as the system knows */
  heardMs(): number
  stop(): void
}

/** A steady click for calibrating the sound, played by the engine in the
 * hidden score WebView. Each reading carries the device clock's time, which
 * both sides share, so the way over the bridge doesn't count. */
export const webViewClicks = (view: ScoreWebView) => ({
  async start(beatMs: number): Promise<ClickTrack> {
    type Reading = { heardMs: number; at: number }
    let last = await view.call<Reading>('clicks.start', beatMs)
    const timer = setInterval(() => {
      view.call<Reading | null>('clicks.read').then(
        (now) => now && (last = now),
        () => undefined,
      )
    }, READ_MS)
    return {
      heardMs: () => last.heardMs + Date.now() - last.at,
      stop() {
        clearInterval(timer)
        void view.call('clicks.stop').catch(() => undefined)
      },
    }
  },
})
