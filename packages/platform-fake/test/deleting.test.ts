import { afterEach, expect, it, vi } from 'vitest'
import {
  changeTime,
  cleanUpDeleted,
  deleteAllData,
  deleteAllLine,
  deletedLine,
  UNDO_LIMIT_MS,
} from '@piano-staff/core'
import {
  fakeAccount,
  memoryDevice,
  memoryPreferences,
  memoryScoreStore,
} from '../src'

afterEach(() => void vi.useRealTimers())
const file = (n: number) => Uint8Array.from([n]).buffer
const at = (ms: number) => vi.useFakeTimers({ toFake: ['Date'], now: ms })

it('cleaning up leaves a deletion another tab may still undo', async () => {
  const start = Date.parse('2026-12-23T10:00:00.000Z')
  at(start)
  const scores = memoryScoreStore()
  const piece = await scores.add(file(1), { title: 'A', composer: '', bars: '1', source: 'file' })
  await scores.remove(piece.id)
  const remove = vi.fn(async () => {})

  at(start + UNDO_LIMIT_MS - 1000)
  await cleanUpDeleted({ scores, thumbnails: { remove } })
  expect(remove).not.toHaveBeenCalled()
  expect((await scores.restore(piece.id)).deleted).toBe(false)

  // deleted again: the limit counts from the last deletion
  await scores.remove(piece.id)
  at(start + UNDO_LIMIT_MS + 1000)
  await cleanUpDeleted({ scores, thumbnails: { remove } })
  expect(await scores.file(piece.scoreHash)).toBeDefined()

  at(start + 2 * UNDO_LIMIT_MS)
  await cleanUpDeleted({ scores, thumbnails: { remove } })
  expect(await scores.file(piece.scoreHash)).toBeUndefined()
  expect(remove).toHaveBeenCalledWith(piece.scoreHash)
})

it('a clock set back keeps a deletion undoable', async () => {
  const start = Date.parse('2026-12-23T10:00:00.000Z')
  at(start)
  const scores = memoryScoreStore()
  const { id } = await scores.add(file(1), { title: 'A', composer: '', bars: '1', source: 'file' })
  await scores.remove(id)
  at(start - 10 * UNDO_LIMIT_MS)
  await cleanUpDeleted({ scores })
  expect((await scores.restore(id)).updatedAt > '2026-12-23T10').toBe(true)
})

it('an ended Undo cleans up its own deletion only, not a later one', async () => {
  const scores = memoryScoreStore()
  const piece = await scores.add(file(1), { title: 'A', composer: '', bars: '1', source: 'file' })
  const first = (await scores.remove(piece.id))!
  await scores.restore(piece.id)
  await cleanUpDeleted({ scores }, [first])
  expect(await scores.file(piece.scoreHash)).toBeDefined()
  const second = (await scores.remove(piece.id))!
  await cleanUpDeleted({ scores }, [first])
  expect(await scores.file(piece.scoreHash)).toBeDefined()
  await cleanUpDeleted({ scores }, [second])
  expect(await scores.file(piece.scoreHash)).toBeUndefined()
})

it('a change is always later than the one before', () => {
  const before = { updatedAt: '2026-12-23T10:00:00.000Z' }
  expect(changeTime(before, Date.parse(before.updatedAt))).toBe(
    '2026-12-23T10:00:00.001Z',
  )
  expect(changeTime(before, 0)).toBe('2026-12-23T10:00:00.001Z')
  expect(changeTime(before, Date.parse('2026-12-24'))).toBe(
    '2026-12-24T00:00:00.000Z',
  )
})

it('says what was deleted, and what deleting everything removes', () => {
  expect(deletedLine([{ title: 'Scheiden und Meiden' }])).toBe(
    'Scheiden und Meiden was deleted',
  )
  expect(deletedLine([{ title: 'A' }, { title: 'B' }])).toBe(
    '2 pieces were deleted',
  )
  const line = (...n: [number, number, number, number]) =>
    deleteAllLine({
      pieces: n[0],
      collections: n[1],
      practised: n[2],
      drills: n[3],
    })
  expect(line(3, 1, 2, 5)).toBe(
    'This removes your 3 pieces, 1 collection, practice history, drill results and settings from this device. It can’t be undone.',
  )
  expect(line(1, 0, 0, 0)).toBe(
    'This removes your 1 piece and settings from this device. It can’t be undone.',
  )
  expect(line(0, 0, 0, 0)).toBe(
    'This removes your settings from this device. It can’t be undone.',
  )
  expect(
    deleteAllLine({ pieces: 0, collections: 2, practised: 0, drills: 0 }, true),
  ).toBe(
    'This removes your 2 collections and settings from this device. It can’t be undone. You are signed out, and your online account keeps its copy: sign in again to get your music back.',
  )
})

it('deletes everything signed out first, then starts the app again', async () => {
  const device = memoryDevice()
  const preferences = memoryPreferences()
  const account = fakeAccount()
  await account.signIn({ email: 'ada@x.test', password: 'right' })
  preferences.set('profileName', 'Ada')
  await device.open().scores.add(file(1), { title: 'A', composer: '', bars: '1', source: 'file' })
  const order: string[] = []
  account.watch(() => order.push('signed out'))
  preferences.watch('profileName', () => order.push('settings'))
  await deleteAllData({
    account,
    preferences,
    data: {
      clear: async () => {
        order.push('data')
        await device.data.clear()
      },
      restart: () => void order.push('restart'),
    },
  })
  expect(order).toEqual(['signed out', 'settings', 'data', 'restart'])
  expect(await device.open().scores.list()).toEqual([])
})

it('a sign-in server that never answers does not hold the deletion up', async () => {
  vi.useFakeTimers()
  const device = memoryDevice()
  const account = fakeAccount()
  await account.signIn({ email: 'ada@x.test', password: 'right' })
  account.signOut = () => new Promise(() => {})
  const done = deleteAllData({
    account,
    preferences: memoryPreferences(),
    data: device.data,
  })
  await vi.advanceTimersByTimeAsync(3000)
  await done
  expect(device.restarts()).toBe(1)
})

it('does not start again when the data could not be deleted', async () => {
  const restart = vi.fn()
  await expect(
    deleteAllData({
      preferences: memoryPreferences(),
      data: { clear: () => Promise.reject(new Error('no')), restart },
    }),
  ).rejects.toThrow('no')
  expect(restart).not.toHaveBeenCalled()
})
