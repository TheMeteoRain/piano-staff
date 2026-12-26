import { expect, test } from 'vitest'
import { pack, unpack } from '../src/bridge'

test('bytes, blobs and missing arguments cross as they were', async () => {
  const bytes = Uint8Array.from([0, 255, 7]).buffer
  const [a, b, c, d] = unpack(
    await pack([bytes, undefined, null, { crop: new Blob(['ab'], { type: 'image/png' }), n: 1.5, gone: undefined }]),
  ) as [ArrayBuffer, unknown, unknown, { crop: Blob; n: number }]
  expect(new Uint8Array(a)).toEqual(new Uint8Array(bytes))
  expect([b, c]).toEqual([undefined, null])
  expect(d.n).toBe(1.5)
  expect('gone' in d).toBe(false)
  expect([d.crop.type, await d.crop.text()]).toEqual(['image/png', 'ab'])
})
