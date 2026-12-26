import { Application, Utils } from '@nativescript/core'

/** How far the status bar and the camera reach in from the top and the left,
 * for what the shell places over its pages: a page keeps clear of them by
 * itself, the shell's own layout on Android doesn't. */
export function safeArea(): { top: number; left: number } {
  const activity =
    Application.android?.foregroundActivity ?? Application.android?.startActivity
  const decor = activity?.getWindow()?.getDecorView()
  const insets =
    decor && androidx.core.view.ViewCompat.getRootWindowInsets(decor)
  if (!insets) return { top: 0, left: 0 }
  const { Type } = androidx.core.view.WindowInsetsCompat
  const taken = insets.getInsets(Type.systemBars() | Type.displayCutout())
  const dips = Utils.layout.toDeviceIndependentPixels
  return { top: dips(taken.top), left: dips(taken.left) }
}
