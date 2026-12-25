import { expect, it, vi } from 'vitest'
import { tauriOpenedFiles, type TauriBridge } from '../src'

function fakeBridge(...answers: unknown[]) {
  let opened: (() => void) | undefined
  const unlisten = vi.fn()
  const bridge = {
    core: { invoke: async () => answers.shift() ?? null },
    event: {
      listen: async (_: string, handler: () => void) => {
        opened = handler
        return unlisten
      },
    },
  } as unknown as TauriBridge
  return { bridge, unlisten, open: () => opened?.() }
}
const waltz = { name: 'Waltz.mxl', bytes: [80, 75] }

it('gives the score the app was opened with, and one opened later', async () => {
  const { bridge, open } = fakeBridge(waltz, { ...waltz, name: 'Next.mxl' })
  const onFile = vi.fn<(file: File) => void>()
  tauriOpenedFiles(onFile, bridge)
  await vi.waitFor(() => expect(onFile).toHaveBeenCalledTimes(1))
  const file = onFile.mock.calls[0]![0]
  expect(file.name).toBe('Waltz.mxl')
  expect(new Uint8Array(await file.arrayBuffer())).toEqual(
    new Uint8Array([80, 75]),
  )
  open()
  await vi.waitFor(() => expect(onFile).toHaveBeenCalledTimes(2))
})

it('gives nothing when started without one, or once stopped', async () => {
  const onFile = vi.fn()
  tauriOpenedFiles(onFile, fakeBridge().bridge)
  const { bridge, unlisten } = fakeBridge(waltz)
  tauriOpenedFiles(onFile, bridge)()
  await vi.waitFor(() => expect(unlisten).toHaveBeenCalled())
  expect(onFile).not.toHaveBeenCalled()
})
