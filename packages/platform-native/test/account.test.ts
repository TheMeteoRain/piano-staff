import { afterEach, expect, it, vi } from 'vitest'

vi.mock('@nativescript/core', () => ({}))
const { sessionFetch } = await import('../src/account')

afterEach(() => void vi.restoreAllMocks())

it('keeps the sign-in an answer sets, sends it, and forgets it on signing out', async () => {
  let kept: string | undefined
  const ask = sessionFetch({
    read: () => kept,
    write: (session) => (kept = session),
  })
  const attributes = 'Path=/api; HttpOnly; Secure; SameSite=Strict'
  const asked = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(
      new Response('{}', {
        headers: { 'set-cookie': `session=abc; ${attributes}` },
      }),
    )
    .mockResolvedValueOnce(new Response('{}'))
    .mockResolvedValueOnce(
      new Response(null, {
        headers: { 'set-cookie': `session=; Max-Age=0; ${attributes}` },
      }),
    )
  await ask('https://api.test/sign-in', { headers: { a: 'b' } })
  expect(asked.mock.calls[0]![1]!.headers).toEqual({ a: 'b' })
  expect(kept).toBe('abc')
  // an answer without one changes nothing
  await ask('https://api.test/token')
  expect(asked.mock.calls[1]![1]!.headers).toEqual({ cookie: 'session=abc' })
  expect(kept).toBe('abc')
  await ask('https://api.test/sign-out')
  expect(kept).toBeUndefined()
})
