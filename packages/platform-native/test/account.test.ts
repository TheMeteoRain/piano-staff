import { afterEach, expect, it, vi } from 'vitest'

vi.mock('@nativescript/core', () => ({}))
const { appAccount, sessionFetch } = await import('../src/account')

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

  // without a connection too, though the backend is asked with the sign-in
  kept = 'abc'
  asked.mockRejectedValueOnce(new TypeError('no connection'))
  await expect(ask('https://api.test/sign-out')).rejects.toThrowErrorMatchingInlineSnapshot(`[TypeError: no connection]`)
  expect(asked.mock.lastCall![1]!.headers).toEqual({ cookie: 'session=abc' })
  expect(kept).toBeUndefined()
})

const API = 'https://api.test'
const ada = { id: 'ada', email: 'ada@x.test', name: 'Ada' }
const keeper = () => {
  let kept: string | undefined
  return {
    read: () => kept,
    write: (value: string | undefined) => void (kept = value),
  }
}
/** An app whose backend answers each path as told. */
function app(answers: Record<string, () => Response>) {
  const asked: { path: string; body: unknown; cookie?: string }[] = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    const path = String(url).replace(`${API}/v1/account/`, '')
    const { cookie } = init!.headers as Record<string, string>
    asked.push({ path, body: JSON.parse(String(init?.body ?? 'null')), cookie })
    return answers[path]?.() ?? new Response('{}', { status: 404 })
  })
  const opened: string[] = []
  const ends: unknown[] = []
  const secret = keeper()
  const items = new Map<string, string>()
  let comeBack!: (link: string) => void
  const account = appAccount(
    { api: API },
    keeper(),
    () => ({
      getItem: (key) => items.get(key) ?? null,
      setItem: (key, value) => void items.set(key, value),
      removeItem: (key) => void items.delete(key),
    }),
    {
      open: (url) => void opened.push(url),
      onLink: (listener) => (comeBack = listener),
      secret,
    },
  )
  return { account, asked, opened, ends, secret, comeBack: (l: string) => comeBack(l) }
}
const signedIn = () =>
  Response.json(
    { ...ada, token: 't', expiresIn: 600 },
    { headers: { 'set-cookie': 'session=abc; Path=/api' } },
  )
const leaving = () => Response.json({ flow: 'f 1', secret: 's3' })

it('leaves for Google with a secret of its own and signs in with the code that comes back', async () => {
  const a = app({ 'app/with/google': leaving, 'app/arrive': signedIn, token: signedIn })
  a.account.onReturn((end) => a.ends.push(end))
  a.account.leaveFor('google')
  await vi.waitFor(() =>
    expect(a.opened).toEqual([`${API}/v1/account/with/google?flow=f%201`]),
  )
  a.comeBack('musicalsight://account?code=c%2F9')
  await vi.waitFor(() => expect(a.ends).toEqual([{ is: 'signed-in' }]))
  expect(a.asked[1]).toMatchObject({
    path: 'app/arrive',
    body: { secret: 's3', code: 'c/9' },
  })
  expect(a.asked[2]).toMatchObject({ path: 'token', cookie: 'session=abc' })
  expect(a.account.user()).toEqual(ada)
  expect(a.secret.read()).toBeUndefined()
})

it('takes no link it did not leave for', async () => {
  const a = app({ 'app/arrive': signedIn, token: signedIn })
  a.account.onReturn((end) => a.ends.push(end))
  a.comeBack('musicalsight://account?code=c9')
  a.comeBack('musicalsight://account?sign-in=link-google&flow=theirs')
  await new Promise((done) => setTimeout(done, 5))
  expect(a.asked).toEqual([])
  expect(a.ends).toEqual([])
})

it('connects Google to the account that has its email, with the password', async () => {
  const a = app({
    'app/with/google': leaving,
    link: () => Response.json({ email: ada.email }),
    'sign-in': signedIn,
  })
  a.account.leaveFor('google')
  await vi.waitFor(() => expect(a.opened).toHaveLength(1))
  a.comeBack('musicalsight://account?sign-in=link-google&flow=f2')
  await vi.waitFor(() => expect(a.asked).toHaveLength(2))
  await new Promise((done) => setTimeout(done, 5))
  // the page that listens came later
  a.account.onReturn((end) => a.ends.push(end))
  expect(a.ends).toEqual([{ is: 'link', vendor: 'google', email: ada.email }])
  await a.account.signIn({ email: ada.email, password: 'right' })
  expect(a.asked[2]).toMatchObject({ path: 'sign-in', cookie: 'link=f2' })
  expect(a.account.user()).toEqual(ada)
})

it('says why a trip did not sign in', async () => {
  const a = app({ 'app/with/google': leaving })
  a.account.onReturn((end) => a.ends.push(end))
  a.account.leaveFor('google')
  await vi.waitFor(() => expect(a.opened).toHaveLength(1))
  a.comeBack('musicalsight://account?sign-in=failed')
  await vi.waitFor(() =>
    expect(a.ends).toEqual([{ is: 'refused', why: 'vendor-failed' }]),
  )
  a.account.leaveFor('apple')
  await vi.waitFor(() =>
    expect(a.ends[1]).toEqual({ is: 'refused', why: 'unavailable' }),
  )
})
