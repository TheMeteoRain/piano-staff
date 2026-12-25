import { expect, it, vi } from 'vitest'
import { tauriSystemParts, type TauriBridge } from '../src'

it('lists what the AppImage carries, and nothing for any other build', async () => {
  const cairo = { name: 'cairo', version: '1.16.0', licence: 'MPL-1.1' }
  const invoke = vi
    .fn()
    .mockResolvedValueOnce([cairo])
    .mockResolvedValueOnce(null)
  const parts = tauriSystemParts({ core: { invoke } } as unknown as TauriBridge)
  expect(await parts()).toEqual([cairo])
  expect(await parts()).toEqual([])
})
