import { ref } from 'nativescript-vue'
import { Application } from '@nativescript/core'

/** True while the on-screen keyboard is up; the shell hides the tab bar. */
export const keyboardUp = ref(false)

/** Follows the keyboard on Android from the window's insets after each
 * layout. Call it once the app's activity exists; later calls do nothing. */
let watching = false
export function watchKeyboard() {
  if (watching) return
  const activity =
    Application.android?.foregroundActivity ?? Application.android?.startActivity
  const decor = activity?.getWindow()?.getDecorView()
  if (!decor) return
  watching = true
  decor.getViewTreeObserver().addOnGlobalLayoutListener(
    new android.view.ViewTreeObserver.OnGlobalLayoutListener({
      onGlobalLayout() {
        const insets = androidx.core.view.ViewCompat.getRootWindowInsets(decor)
        const up = !!insets?.isVisible(
          androidx.core.view.WindowInsetsCompat.Type.ime(),
        )
        if (up !== keyboardUp.value) keyboardUp.value = up
      },
    }),
  )
}
