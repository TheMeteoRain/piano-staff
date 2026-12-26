import { base64, type ScoreWebView } from './score-webview-host'

/** The start of a score, played by the engine in the hidden score WebView
 * (score-webview/page.ts, window.score.listen). */
export function webViewListening(view: ScoreWebView) {
  return {
    /** Plays the first `ms`; resolves with how long that part is, once it
     * sounds. */
    start: (file: ArrayBuffer, ms: number) =>
      view.call<number>('listen.start', base64(file), ms),
    state: () =>
      view.call<{ position: number; playing: boolean }>('listen.state'),
    stop() {
      view.call('listen.stop').catch((error: unknown) => {
        console.warn('Score WebView: listen.stop failed', error)
      })
    },
  }
}
