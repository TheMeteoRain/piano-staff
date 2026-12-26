import type { LoadedScore, NotationRenderer } from '@piano-staff/core'
import { base64, type ScoreWebView } from './score-webview-host'

/** NotationRenderer backed by the engine in the hidden score WebView. */
export function webViewNotationRenderer(view: ScoreWebView): NotationRenderer {
  return {
    load: (file) => view.call<LoadedScore>('load', base64(file)),
    page: (page, layout) => view.call<string>('page', page, layout),
    pages: (layout, pageView) =>
      view.call<string[]>('pages', layout, pageView),
    notesAt: (timeMs) => view.call<string[]>('notesAt', timeMs),
    thumbnail: (file) => view.call<string>('thumbnail', base64(file)),
    firstPage: (file) => view.call<string>('firstPage', base64(file)),
    duration: (file) => view.call<number>('duration', base64(file)),
    snippet: (mei) => view.call<string>('snippet', mei),
    // the score exporter engraves the printed score inside the WebView
    printed: () => Promise.reject(new Error('Printing runs in the WebView')),
    // shortcut: the editor is web only for now; bridge engrave when the
    // mobile app gets the editor
    engrave: () => Promise.reject(new Error('The editor is not on mobile yet')),
  }
}
