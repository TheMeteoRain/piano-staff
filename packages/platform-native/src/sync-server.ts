/// <reference types="@nativescript/types-android" />
import { AccountError, type Account, type SyncServer } from '@piano-staff/core'
import { httpSyncServer } from '@piano-staff/platform-web/sync-server'

/** ms of silence that mean the connection is gone; the backend sends a
 * comment every 10 s on the live one */
const SILENCE = 25_000

interface Call {
  cancel(): void
}
interface CallListener {
  onOpen(status: number): void
  onLine(line: string): void
  onEnd(error: string | null): void
}
declare const fi: {
  akash: {
    piano: {
      mobile: {
        BackendCall: {
          new (
            method: string,
            url: string,
            token: string,
            /** the runtime passes an ArrayBuffer as a ByteBuffer */
            body: ArrayBuffer | null,
            silenceMs: number,
            listener: CallListener,
          ): Call
          Listener: new (listener: CallListener) => CallListener
        }
      }
    }
  }
}

/** SyncServer over the backend's HTTP API: files go up, and the live
 * /** SyncServer over the backend's HTTP API: files are asked for and go up, and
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
    {
      body = null,
      line,
      open,
      signal,
    }: {
      body?: ArrayBuffer | null
      line?: (line: string) => void
      open?: () => void
      signal?: AbortSignal
    },
  ) {
    const token = await account.accessToken()
    if (!token || signal?.aborted) throw new AccountError('unavailable')
    return new Promise<number>((resolve, reject) => {
      let answered = 0
      const { BackendCall } = fi.akash.piano.mobile
      const made = new BackendCall(
        method,
        `${options.api}/v1/${path}`,
        token,
        body,
        SILENCE,
        new BackendCall.Listener({
          onOpen(status) {
            answered = status
            if (status < 400) open?.()
          },
          onLine: (text) => line?.(text),
          onEnd: (error) =>
            error ? reject(new AccountError('unavailable')) : resolve(answered),
        }),
      )
      signal?.addEventListener('abort', () => made.cancel())
    })
  }
  const call = async (...request: Parameters<typeof ask>) => {
    if ((await ask(...request)) >= 400) throw new AccountError('unavailable')
  }
  return {
    ...httpSyncServer(options, account),
    async hasFile(hash) {
      const status = await ask('HEAD', `files/${hash}`, {})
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
