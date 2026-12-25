import { describe, expect, it } from 'vitest'
import type { KeptReading, ReadingStore } from '@piano-staff/core'

/** A kept reading of two photos, the second a PDF's page, one line done. */
export const keptReading = (): KeptReading => ({
  photos: [
    { image: new Blob(['photo one'], { type: 'image/jpeg' }) },
    { image: new Blob(['page two'], { type: 'image/png' }), pdf: { name: 'Minuet.pdf', pages: 3, page: 2 } },
  ],
  maestro: 7,
  source: { pdfs: ['Minuet.pdf'], pages: 1, photos: 1, leftOut: 2, names: ['Page 2', 'Photo 1'] },
  typed: { title: 'Minuet in G' },
  details: { composer: { state: 'read', value: 'Petzold', photo: 1 } },
  progress: { step: 'notes', share: 0.5, lines: 2, line: 2, seen: [{ pages: 1, lines: [{ measures: 4, done: true }, { measures: 1 }] }] },
  lines: [{ line: 1, tokens: ['clef:G2', '|'], confidence: 0.9 }],
  elapsed: 12_000,
})

const text = (blob: Blob) => blob.text()

/** Behaviour every ReadingStore adapter must share; run it in each
 * adapter's tests. */
export function readingStoreContract(name: string, make: () => ReadingStore | Promise<ReadingStore>) {
  describe(`${name} meets the ReadingStore contract`, () => {
    it('keeps nothing at first', async () => {
      expect(await (await make()).load()).toBeUndefined()
    })

    it('keeps a reading with its photos, in order', async () => {
      const store = await make()
      const reading = keptReading()
      await store.keep(reading)
      const loaded = await store.load()
      expect(loaded).toMatchObject({ ...reading, photos: [{}, { pdf: reading.photos[1]!.pdf }] })
      expect(await Promise.all(loaded!.photos!.map((p) => text(p.image)))).toEqual(['photo one', 'page two'])
    })

    it('updates what changes as it reads', async () => {
      const store = await make()
      await store.keep(keptReading())
      const lines = [...keptReading().lines, { line: 2, tokens: ['|'], confidence: 0.8 }]
      await store.update({ lines, elapsed: 20_000 })
      const loaded = await store.load()
      expect(loaded?.lines).toEqual(lines)
      expect(loaded?.elapsed).toBe(20_000)
      expect(loaded?.typed).toEqual({ title: 'Minuet in G' })
      expect(loaded?.photos).toHaveLength(2)
    })

    it('keeps one reading at a time', async () => {
      const store = await make()
      await store.keep(keptReading())
      await store.keep({ ...keptReading(), photos: [{ image: new Blob(['other']) }], maestro: 4 })
      const loaded = await store.load()
      expect(loaded?.maestro).toBe(4)
      expect(await Promise.all(loaded!.photos!.map((p) => text(p.image)))).toEqual(['other'])
    })

    it('forgets the reading when removed, and an update after does nothing', async () => {
      const store = await make()
      await store.keep(keptReading())
      await store.remove()
      await store.update({ elapsed: 1 })
      expect(await store.load()).toBeUndefined()
    })
  })
}
