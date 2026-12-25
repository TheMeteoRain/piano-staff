import type { ScoreWebView } from './score-webview-host'

/** Native motion at the full frame rate: with no WebView drawing, notes the
 * app moves by itself kept only a frame in three or four on the emulator, so
 * the hidden score WebView asks for every frame while held. It costs a tenth
 * of a processor core, so it is held only while they move. */
export function webViewSteadyFrames(view: ScoreWebView) {
  // a drill played again shows before the last one is gone
  let holders = 0
  const change = (by: number) => {
    const before = holders > 0
    holders += by
    if (holders > 0 !== before)
      void view.call('steadyFrames', holders > 0).catch(() => undefined)
  }
  return { hold: () => change(1), release: () => change(-1) }
}
