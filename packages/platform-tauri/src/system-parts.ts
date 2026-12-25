import type { SystemPart } from '@piano-staff/core'
import type { TauriBridge } from './midi-input'

/** The system libraries this copy of the desktop app carries
 * (`src-tauri/src/licences.rs`). */
export const tauriSystemParts =
  (
    bridge: TauriBridge | undefined = (
      globalThis as { __TAURI__?: TauriBridge }
    ).__TAURI__,
  ) =>
  async (): Promise<SystemPart[]> =>
    (await bridge?.core.invoke<SystemPart[]>('system_parts')) ?? []
