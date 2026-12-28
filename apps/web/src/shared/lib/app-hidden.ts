import { onScopeDispose } from 'vue'

/** Runs `run` when the app goes out of sight: another tab or app, a minimised
 * window, the screen turned off. Until the scope it is called in ends. */
export function whenHidden(run: () => void) {
  const changed = () => {
    if (document.visibilityState === 'hidden') run()
  }
  document.addEventListener('visibilitychange', changed)
  onScopeDispose(() => document.removeEventListener('visibilitychange', changed))
}
