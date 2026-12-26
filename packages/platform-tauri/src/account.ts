import type { Account } from '@piano-staff/core'
import { httpAccount } from '@piano-staff/platform-web/account'
import type { TauriBridge } from './midi-input'

export interface TauriAccountOptions {
  /** opens a page of the app */
  go?: (to: string) => void
  storage?: () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
  bridge?: TauriBridge
}

/** Account against the backend through the app's Rust side
 * (`src-tauri/src/account.rs`), which keeps the sign-in out of scripts'
 * reach. Google opens in the person's browser; back from there, Profile is
 * opened as the web app's is. */
export function tauriAccount({
  go = (to) => location.assign(to),
  storage,
  bridge = (globalThis as { __TAURI__?: TauriBridge }).__TAURI__,
}: TauriAccountOptions = {}): Account {
  const account = httpAccount({
    api: '',
    storage,
    async fetch(path, init) {
      const { status, body } = await bridge!.core.invoke<{
        status: number
        body: string
      }>('account_request', {
        method: init?.method ?? 'GET',
        path,
        body: init?.body ?? null,
      })
      return new Response(body || null, { status })
    },
  })
  return {
    ...account,
    leaveFor: (vendor) =>
      void bridge!.core
        .invoke<string | null>('account_leave', { vendor })
        .catch(() => 'sign-in=failed')
        .then((end) => end && go(`/profile?${end}`)),
  }
}
