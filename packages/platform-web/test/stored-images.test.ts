import { expect, it } from 'vitest'
import { fromStored, toStored } from '../src/stored-images'

it('stores images as bytes and gives them back, one that is used twice still one', async () => {
  const file = new Blob(['a page'], { type: 'application/pdf' })
  const pdf = { name: 'Suite.pdf', file }
  const stored = await toStored([{ pdf, page: 1 }, { pdf, page: 2, note: undefined }])
  expect(stored[0]!.pdf.file).not.toBeInstanceOf(Blob)
  expect(stored[0]!.pdf).toBe(stored[1]!.pdf)

  const back = fromStored(structuredClone(stored))
  expect(back[0]!.pdf).toBe(back[1]!.pdf)
  expect(back[1]!.page).toBe(2)
  expect(back[0]!.pdf.file.type).toBe('application/pdf')
  expect(await back[0]!.pdf.file.text()).toBe('a page')
})

it('leaves an image that was stored as a Blob, and anything else, as it is', async () => {
  const crop = new Blob(['x'])
  expect(fromStored({ crop }).crop).toBe(crop)
  expect(fromStored(undefined)).toBeUndefined()
  const bytes = new Uint8Array([1])
  expect((await toStored({ bytes, at: null })).bytes).toBe(bytes)
})
