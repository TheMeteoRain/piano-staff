/// <reference types="@nativescript/types-android" />

/** ms of silence that mean the connection is gone; the backend says
 * something every 10 s while an answer goes on */
export const SILENCE = 25_000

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
            contentType: string | null,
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

/** A request in App_Resources' BackendCall: resolves with the answer's
 * status once it has ended, and rejects when the connection breaks, stays
 * silent, or `signal` aborts. */
export function backendCall(
  method: string,
  url: string,
  token: string,
  options: {
    body?: ArrayBuffer
    type?: string
    silence?: number
    /** the answer has begun, and isn't a refusal */
    open?: () => void
    line?: (line: string) => void
    signal?: AbortSignal
  } = {},
): Promise<number> {
  const { body = null, type = null, silence = SILENCE, signal } = options
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error('cancelled'))
    let answered = 0
    const { BackendCall } = fi.akash.piano.mobile
    const made = new BackendCall(
      method,
      url,
      token,
      type,
      body,
      silence,
      new BackendCall.Listener({
        onOpen(status) {
          answered = status
          if (status < 400) options.open?.()
        },
        onLine: (text) => options.line?.(text),
        onEnd: (error) => (error ? reject(new Error(error)) : resolve(answered)),
      }),
    )
    signal?.addEventListener('abort', () => made.cancel())
  })
}
