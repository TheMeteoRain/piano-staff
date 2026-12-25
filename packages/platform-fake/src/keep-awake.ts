import type { KeepAwake } from '@piano-staff/core'

export interface FakeKeepAwake extends KeepAwake {
  readonly held: boolean
}

/** KeepAwake that only remembers whether it is held. */
export function fakeKeepAwake(): FakeKeepAwake {
  let held = false
  return {
    hold: () => void (held = true),
    release: () => void (held = false),
    get held() {
      return held
    },
  }
}
