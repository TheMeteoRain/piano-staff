import {
  AccountError,
  type Account,
  type SyncRecord,
  type SyncServer,
} from '@piano-staff/core'
import { linesOf } from './lines'

/** ms of silence that mean the live connection is gone; the backend sends a
 * comment every 10 s */
const SILENCE = 25_000

/** SyncServer over the backend's HTTP API (apps/api). */
export function httpSyncServer(
  options: { readonly api: string },
  account: Pick<Account, 'accessToken'>,
): SyncServer {
  async function ask(path: string, init: RequestInit = {}) {
    const token = await account.accessToken()
    if (!token) throw new AccountError('unavailable')
    return fetch(`${options.api}/v1/${path}`, {
      ...init,
      headers: { ...init.headers, authorization: `Bearer ${token}` },
    }).catch(() => {
      throw new AccountError('unavailable')
    })
  }
  async function done(path: string, init?: RequestInit) {
    const response = await ask(path, init)
    if (!response.ok) throw new AccountError('unavailable')
    return response
  }
  return {
    changes: async (since) => (await done(`changes?since=${since}`)).json(),
    push: async (records: SyncRecord[]) =>
      (
        await done('changes', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(records),
        })
      ).json(),
    // read with fetch: EventSource can't carry the access token
    async follow(changed, signal) {
      const { body } = await done('changes/live', { signal })
      changed()
      for await (const line of linesOf(body!, SILENCE))
        if (line.startsWith('data:')) changed()
    },
    async hasFile(hash) {
      const { ok, status } = await ask(`files/${hash}`, { method: 'HEAD' })
      if (!ok && status !== 404) throw new AccountError('unavailable')
      return ok
    },
    file: async (hash) => (await done(`files/${hash}`)).arrayBuffer(),
    async putFile(hash, file) {
      await done(`files/${hash}`, { method: 'PUT', body: file })
    },
  }
}
