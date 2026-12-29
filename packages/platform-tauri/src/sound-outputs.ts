import type { SoundOutputs } from '@piano-staff/core'
import type { TauriBridge } from './midi-input'

/** The system's sound output, asked of the Rust side (`src-tauri/src/sound.rs`):
 * no permission needed. Another one is picked outside the app's window, so it
 * is looked at again when the window is back in front. */
export const tauriSoundOutputs = (
  bridge: TauriBridge | undefined = (globalThis as { __TAURI__?: TauriBridge })
    .__TAURI__,
): SoundOutputs => ({
  current: async () =>
    (await bridge?.core.invoke<string | null>('sound_output')) ?? undefined,
  onChange(run) {
    window.addEventListener('focus', run)
    return () => window.removeEventListener('focus', run)
  },
})
