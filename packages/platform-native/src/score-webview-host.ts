/** The part of a WebView the adapters call (ui-webview's AWebView fits). */
export interface ScriptRunner {
  executePromise<T>(script: string, timeout?: number): Promise<T>
}

/** Score files cross the bridge as base64, since it carries only strings. */
export function base64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000)
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}

export const fromBase64 = (text: string) =>
  Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer

/**
 * The hidden score WebView (score-webview/page.ts) the native notation
 * adapters share. The app mounts it and attaches it once its page has
 * loaded; calls made before then wait. Calls run one at a time, since each
 * one may replace the score Verovio has loaded.
 */
export function scoreWebView() {
  let attach!: (runner: ScriptRunner) => void
  const ready = new Promise<ScriptRunner>((resolve) => (attach = resolve))
  let queue: Promise<unknown> = Promise.resolve()
  return {
    attach,
    /** Calls window.score[method] in the page with JSON arguments. */
    call<T>(method: string, ...args: unknown[]): Promise<T> {
      const script = `return window.score.${method}(${args
        .map((a) => JSON.stringify(a))
        .join(', ')})`
      const result = queue
        .then(() => ready)
        .then((view) => view.executePromise<T>(script, 60_000))
      queue = result.catch(() => undefined)
      return result
    },
  }
}

export type ScoreWebView = ReturnType<typeof scoreWebView>
