import { AccountError, type Account, type SyncServer } from '@piano-staff/core'
import { httpSyncServer } from '@piano-staff/platform-web/sync-server'
import { backendCall } from './backend-call'

/** SyncServer over the backend's HTTP API: files are asked for and go up, and
 * the live connection is read, in App_Resources' BackendCall. NativeScript's
 * own requests fail on a HEAD answered with 404. */
export function nativeSyncServer(
  options: { readonly api: string },
  account: Pick<Account, 'accessToken'>,
): SyncServer {
  /** Resolves with the answer's status, once it has ended. */
  async function ask(
    method: string,
    path: string,
    request: Parameters<typeof backendCall>[3] = {},
  ) {
    const token = await account.accessToken()
    if (!token) throw new AccountError('unavailable')
    return backendCall(method, `${options.api}/v1/${path}`, token, request).catch(
      () => {
        throw new AccountError('unavailable')
      },
    )
  }
  const call = async (...request: Parameters<typeof ask>) => {
    if ((await ask(...request)) >= 400) throw new AccountError('unavailable')
  }
  return {
    ...httpSyncServer(options, account),
    async hasFile(hash) {
      const status = await ask('HEAD', `files/${hash}`)
      if (status >= 400 && status !== 404) throw new AccountError('unavailable')
      return status < 400
    },
    follow: (changed, signal) =>
      call('GET', 'changes/live', {
        open: changed,
        line: (text) => text.startsWith('data:') && changed(),
        signal,
      }),
    putFile: (hash, file) =>
      // the copy drops any native buffer (one read from a file sits at its
      // end) so all of it is sent
      call('PUT', `files/${hash}`, { body: file.slice(0) }),
  }
}
