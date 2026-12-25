import { isAndroid, isIOS } from '@nativescript/core'
import type { Theme } from '@piano-staff/core'

/**
 * Shows the app light, dark or following the device, without a restart:
 * the platform's own night mode changes, so NativeScript moves the `ns-dark`
 * class on every root view and modal, and `appearance` follows. On Android
 * the activity handles uiMode itself (AndroidManifest configChanges), so it
 * is not recreated.
 */
export function applyTheme(theme: Theme) {
  if (isAndroid) {
    const delegate = androidx.appcompat.app.AppCompatDelegate
    delegate.setDefaultNightMode(
      theme === 'dark'
        ? delegate.MODE_NIGHT_YES
        : theme === 'light'
          ? delegate.MODE_NIGHT_NO
          : delegate.MODE_NIGHT_FOLLOW_SYSTEM,
    )
  } else if (isIOS) {
    const style =
      theme === 'dark'
        ? UIUserInterfaceStyle.Dark
        : theme === 'light'
          ? UIUserInterfaceStyle.Light
          : UIUserInterfaceStyle.Unspecified
    const windows = UIApplication.sharedApplication.windows
    for (let i = 0; i < windows.count; i++)
      windows.objectAtIndex(i).overrideUserInterfaceStyle = style
  }
}
