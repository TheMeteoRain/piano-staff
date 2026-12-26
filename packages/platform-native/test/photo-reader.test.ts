import { expect, it, vi } from 'vitest'

vi.mock('@nativescript/core', () => ({}))
const { multipart } = await import('../src/photo-reader')

it('sends the photos as they are, with what is known of them, as a browser does', async () => {
  // bytes that would break if anything took them for text
  const bytes = new Uint8Array([0xff, 0xd8, 0, 13, 10, 45, 45, 255])
  const sent = await multipart(
    {
      photos: [
        new Blob([bytes], { type: 'image/jpeg' }),
        new Blob(['two'], { type: 'image/png' }),
      ],
      finished: '[{"line":1}]',
      seen: '[["é"],[]]',
    },
    'x1',
  )
  const form = await new Response(sent, {
    headers: { 'content-type': 'multipart/form-data; boundary=x1' },
  }).formData()
  const photos = form.getAll('photo') as File[]
  expect(photos.map((p) => [p.name, p.type])).toEqual([
    ['1', 'image/jpeg'],
    ['2', 'image/png'],
  ])
  expect(new Uint8Array(await photos[0]!.arrayBuffer())).toEqual(bytes)
  expect(form.get('finished')).toBe('[{"line":1}]')
  expect(form.get('seen')).toBe('[["é"],[]]')
})
