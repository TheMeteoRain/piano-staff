import type { TauriBridge } from './midi-input'

/** The way to Grafana from the Rust side: its collector can't allow the
 * address of the app's own pages on macOS and Linux (`tauri://localhost`).
 * The address it may ask is in `src-tauri/capabilities/default.json`. */
export const tauriSendReports = () =>
  (globalThis as { __TAURI__?: TauriBridge }).__TAURI__?.http?.fetch
