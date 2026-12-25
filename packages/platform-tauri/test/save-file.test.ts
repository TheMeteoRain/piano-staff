import { expect, it } from 'vitest'
import { tauriChoosePlace, tauriSaveFile, type TauriBridge } from '../src'

/** The Rust side in memory: files by name, once finished. */
function fakeDisk(room = Infinity) {
  const files = new Map<string, number[]>()
  const open = new Map<number, { name: string; bytes: number[] }>()
  let last = 0
  const invoke = async (
    command: string,
    args: { name: string; id?: number } & Uint8Array,
    options: { headers: { saving: string } },
  ) => {
    if (command === 'start_saving') {
      open.set(++last, { name: args.name, bytes: [] })
      return last
    }
    const id = args.id ?? Number(options.headers.saving)
    const file = open.get(id)!
    if (command === 'save_part') {
      if (file.bytes.length + args.length > room) throw new Error('No room')
      file.bytes.push(...args)
    } else {
      open.delete(id)
      if (command === 'finish_saving') files.set(file.name, file.bytes)
    }
  }
  return { bridge: { core: { invoke } } as unknown as TauriBridge, files, open }
}

it('saves a file whole or in parts', async () => {
  const { bridge, files } = fakeDisk()
  const save = tauriSaveFile(bridge)
  await save({ name: 'a.pdf', type: '', data: Uint8Array.of(1, 2) })
  await save({ name: 'b.zip', type: '', data: [Uint8Array.of(1), Uint8Array.of(2, 3)] })
  expect(Object.fromEntries(files)).toEqual({ 'a.pdf': [1, 2], 'b.zip': [1, 2, 3] })
})

it('rejects and leaves nothing when it can’t be written', async () => {
  const { bridge, files, open } = fakeDisk(2)
  await expect(
    tauriSaveFile(bridge)({ name: 'b.zip', type: '', data: [Uint8Array.of(1, 2), Uint8Array.of(3)] }),
  ).rejects.toThrow('No room')
  expect([files.size, open.size]).toEqual([0, 0])
})

it('saves where the learner chose, under the name they gave, or not at all', async () => {
  const asked: unknown[] = []
  let answer: { id: number; name: string } | null = { id: 7, name: 'Mine.zip' }
  const invoke = async (command: string, args: unknown) => {
    asked.push([command, args])
    return command === 'choose_place' ? answer : 1
  }
  const choose = tauriChoosePlace({ core: { invoke } } as unknown as TauriBridge)
  const place = await choose('Backup.zip')
  expect(place?.name).toBe('Mine.zip')
  await place!.save({ name: 'Backup.zip', type: '', data: Uint8Array.of(1) })
  expect(asked.slice(0, 2)).toEqual([
    ['choose_place', { name: 'Backup.zip' }],
    ['start_saving', { name: 'Mine.zip', place: 7 }],
  ])
  answer = null
  expect(await choose('Backup.zip')).toBeUndefined()
})
