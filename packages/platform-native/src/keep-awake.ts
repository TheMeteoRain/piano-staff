import { allowSleepAgain, keepAwake } from '@nativescript-community/insomnia'
import type { KeepAwake } from '@piano-staff/core'

/** The screen stays on through insomnia (the platform's idle timer). */
export function insomniaKeepAwake(): KeepAwake {
  let held = false
  return {
    hold() {
      if (held) return
      held = true
      void keepAwake()
    },
    release() {
      if (!held) return
      held = false
      void allowSleepAgain()
    },
  }
}
