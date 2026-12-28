import type { GridLayout } from '@nativescript/core'
import { AWebView } from '@nativescript-community/ui-webview'

type Handlers = Record<string, (e: { data: never }) => void>

// Verovio, the fonts and the piano's samples stay loaded in it from one
// visit of Practice to the next: loading them is most of the wait for Play
let kept: AWebView | undefined
const loaded = new WeakSet<AWebView>()

function make() {
  const view = new AWebView()
  // native views outlive the page they are taken out of
  view.reusable = true
  view.set('mediaPlaybackRequiresUserAction', false)
  view.scrollBarIndicatorVisible = false
  view.on('loadFinished', () => loaded.add(view))
  view.src = 'https://appassets.androidplatform.net/score-webview/index.html'
  return view
}

/** Puts the score WebView into `place` and calls `ready` once its page has
 * loaded. Returns a function that takes it out, to be called before the
 * page it is on is torn down. */
export function showScoreView(
  place: GridLayout,
  ready: (view: AWebView) => void,
  handlers: Handlers,
) {
  // one still on another page, or of an activity gone since, is no use here
  if (!kept || kept.parent || (kept._context && kept._context !== place._context))
    kept = make()
  const view = kept
  const onReady = () => ready(view)
  view.on('loadFinished', onReady)
  for (const [name, run] of Object.entries(handlers)) view.on(name, run as never)
  place.addChild(view)
  if (loaded.has(view)) ready(view)
  return () => {
    view.off('loadFinished', onReady)
    for (const [name, run] of Object.entries(handlers))
      view.off(name, run as never)
    if (view.parent === place) place.removeChild(view)
  }
}
