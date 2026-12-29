import { expect, it } from 'vitest'
import { tauriSoundOutputs, type TauriBridge } from '../src'

const answering = (name: string | null) =>
  ({
    core: {
      invoke: async (command: string) =>
        command === 'sound_output' ? name : undefined,
    },
  }) as unknown as TauriBridge

it('names the output the system uses, and nothing where it can’t tell', async () => {
  expect(await tauriSoundOutputs(answering('WH-1000XM4')).current()).toBe('WH-1000XM4')
  expect(await tauriSoundOutputs(answering(null)).current()).toBeUndefined()
  expect(tauriSoundOutputs(answering(null)).permission).toBeUndefined()
})
