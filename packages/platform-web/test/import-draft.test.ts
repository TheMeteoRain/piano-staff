import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { keptReading } from '@piano-staff/platform-fake'
import { indexedDbImportDraft } from '../src/import-draft'
import { indexedDbReadingStore } from '../src/reading-store'

const page = (name: string) => ({ blob: new Blob([name], { type: 'image/png' }), pasted: name })

it('keeps an import across a reload, apart from the kept reading', async () => {
  const draft = indexedDbImportDraft('draft')
  expect(await draft.load()).toBeUndefined()
  await draft.keep([page('one'), page('two')])
  await draft.setOpen(true)

  // another store on the same database, as after a reload
  const readings = indexedDbReadingStore('draft')
  await readings.keep(keptReading())
  await readings.remove()
  const loaded = await indexedDbImportDraft('draft').load()
  expect(loaded?.open).toBe(true)
  expect(loaded?.pages.map((p) => p.pasted)).toEqual(['one', 'two'])

  await draft.remove()
  expect(await draft.load()).toBeUndefined()
})
