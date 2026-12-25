import { expect, it, vi } from 'vitest'
import type { UpdateState } from '@piano-staff/core'
import { tauriAppUpdates, type TauriBridge } from '../src'

function fakeBridge(now: Promise<UpdateState | null>) {
  let changed: ((event: { payload: UpdateState }) => void) | undefined
  const invoke = vi.fn(() => now)
  const unlisten = vi.fn()
  const bridge = {
    core: { invoke },
    event: {
      listen: async (_: string, handler: typeof changed) => {
        changed = handler
        return unlisten
      },
    },
  } as unknown as TauriBridge
  return {
    bridge,
    invoke,
    unlisten,
    change: (payload: UpdateState) => changed?.({ payload }),
  }
}

it('gives the state now, then every change until stopped', async () => {
  const { bridge, unlisten, change } = fakeBridge(
    Promise.resolve({ kind: 'checking' }),
  )
  const onState = vi.fn()
  const stop = tauriAppUpdates(bridge).watch(onState)
  await vi.waitFor(() => expect(onState).toHaveBeenCalledWith({ kind: 'checking' }))
  change({ kind: 'ready', version: '0.9.0' })
  expect(onState).toHaveBeenLastCalledWith({ kind: 'ready', version: '0.9.0' })
  stop()
  change({ kind: 'current' })
  expect(onState).toHaveBeenCalledTimes(2)
  await vi.waitFor(() => expect(unlisten).toHaveBeenCalled())
})

it('keeps a change that came before the answer', async () => {
  let answer!: (state: UpdateState) => void
  const { bridge, invoke, change } = fakeBridge(
    new Promise((resolve) => (answer = resolve)),
  )
  const onState = vi.fn()
  tauriAppUpdates(bridge).watch(onState)
  await vi.waitFor(() => expect(invoke).toHaveBeenCalled())
  change({ kind: 'current' })
  answer({ kind: 'checking' })
  await Promise.resolve()
  await Promise.resolve()
  expect(onState.mock.calls).toEqual([[{ kind: 'current' }]])
})

it('gives nothing to show for a copy that doesn’t update itself, and restarts', async () => {
  const { bridge, invoke } = fakeBridge(Promise.resolve(null))
  const onState = vi.fn()
  const updates = tauriAppUpdates(bridge)
  updates.watch(onState)
  await vi.waitFor(() => expect(onState).toHaveBeenCalledWith(undefined))
  updates.restart()
  expect(invoke).toHaveBeenLastCalledWith('restart_to_update')
})
