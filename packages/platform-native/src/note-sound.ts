import type { NoteSound } from '@piano-staff/core'
import type { ScoreWebView } from './score-webview-host'

/** Notes and chords played by smplr in the hidden score WebView, from the
 * app's bundled piano samples (score-webview/page.ts, window.score.sound). */
export function webViewNoteSound(view: ScoreWebView): NoteSound {
  return {
    load: (sounds) => view.call('sound.load', sounds),
    play(pitches) {
      view.call('sound.play', pitches).catch((error: unknown) => {
        console.warn('Score WebView: sound.play failed', error)
      })
    },
  }
}
