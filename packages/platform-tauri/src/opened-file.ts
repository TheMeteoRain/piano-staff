import type { TauriBridge } from './midi-input'

/** Hands `onFile` the score file the desktop app was opened with ("Open
 * with", a double click), once, and on macOS one opened while it runs. Returns
 * how to stop. */
export function tauriOpenedFiles(
  onFile: (file: File) => void,
  bridge: TauriBridge | undefined = (
    globalThis as { __TAURI__?: TauriBridge }
  ).__TAURI__,
): () => void {
  if (!bridge) return () => {}
  let stopped = false
  async function ask() {
    const opened = await bridge!.core.invoke<{
      name: string
      bytes: number[]
    } | null>('opened_file')
    if (opened && !stopped)
      onFile(new File([new Uint8Array(opened.bytes)], opened.name))
  }
  void ask()
  const listening = bridge.event.listen('opened-file', () => void ask())
  return () => {
    stopped = true
    void listening.then((unlisten) => unlisten())
  }
}
