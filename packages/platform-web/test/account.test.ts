import { afterAll, afterEach, beforeAll, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { AccountError } from '@piano-staff/core'
import { httpAccount } from '../src/account'

const API = 'https://app.test/api'
const ada = { id: 'person-1', email: 'ada@x.test', name: 'Ada' }

function memoryStorage(): Storage {
  const items = new Map<string, string>()
  return {
    get length() {
      return items.size
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
    key: (i) => [...items.keys()][i] ?? null,
  }
}

let asked: string[] = []
/** what the server says to a renewal */
let renewal: () => Response | Promise<Response>
/** seconds the tokens last */
let lasts = 600
const signedInAs = (person = ada) =>
  HttpResponse.json({
    ...person,
    token: `token-${asked.length}`,
    expiresIn: lasts,
  })
const server = setupServer(
  http.post(`${API}/v1/account/:what`, async ({ request, params }) => {
    asked.push(String(params.what))
    if (params.what === 'sign-out')
      return new HttpResponse(null, { status: 204 })
    if (params.what === 'token') return renewal()
    const form = (await request.json()) as Record<string, string>
    if (form.email === 'taken@x.test')
      return HttpResponse.json({ error: 'email_taken' }, { status: 409 })
    if (form.password === 'wrong')
      return HttpResponse.json(
        { error: 'wrong_password', left: 3 },
        { status: 401 },
      )
    if (form.password === 'locked')
      return HttpResponse.json(
        { error: 'too_many_tries', retryAfter: 900 },
        { status: 429 },
      )
    if (form.password === 'broken') return HttpResponse.error()
    return signedInAs()
  }),
)
beforeAll(() => server.listen())
afterEach(() => {
  asked = []
  lasts = 600
})
afterAll(() => server.close())

const setup = (storage = memoryStorage()) => {
  renewal = () => signedInAs()
  return { storage, account: httpAccount({ api: API, storage: () => storage }) }
}
const form = { email: 'ada@x.test', password: 'right' }

it('signs in, tells who it is, and still knows at the next visit', async () => {
  const { account, storage } = setup()
  const seen: unknown[] = []
  account.watch((user) => seen.push(user))
  expect(account.user()).toBeNull()
  expect(await account.accessToken()).toBeNull()

  await account.signIn(form)
  expect(account.user()).toEqual(ada)
  expect(seen).toEqual([ada])
  expect(await account.accessToken()).toBe('token-1')
  expect(asked).toEqual(['sign-in'])
  expect(storage.getItem('account')).not.toContain('token')

  const next = setup(storage).account
  expect(next.user()).toEqual(ada)
  expect(await next.accessToken()).toBe('token-2')
})

it.each([
  ['wrong', 'wrong-password', { triesLeft: 3, retryAfter: undefined }],
  ['locked', 'too-many-tries', { triesLeft: undefined, retryAfter: 900 }],
  ['broken', 'unavailable', {}],
] as const)(
  'says why a sign-in failed: %s',
  async (password, code, details) => {
    const { account } = setup()
    await expect(account.signIn({ ...form, password })).rejects.toEqual(
      new AccountError(code, details),
    )
    expect(account.user()).toBeNull()
  },
)

it('registers and is signed in, or says the email is taken', async () => {
  const { account } = setup()
  await expect(
    account.register({ ...form, email: 'taken@x.test', name: 'T' }),
  ).rejects.toMatchObject({ code: 'email-taken' })
  await account.register({ ...form, name: 'Ada' })
  expect(account.user()).toEqual(ada)
})

it('renews a token that has run out, once for callers at the same time', async () => {
  lasts = 0
  const { account } = setup()
  await account.signIn(form)
  const [a, b] = await Promise.all([
    account.accessToken(),
    account.accessToken(),
  ])
  expect(a).toBe('token-2')
  expect(b).toBe(a)
  expect(asked).toEqual(['sign-in', 'token'])
})

it('is signed out when the server ended the sign-in, not when it is away', async () => {
  lasts = 0
  const { account } = setup()
  await account.signIn(form)
  renewal = () => new HttpResponse(null, { status: 502 })
  await expect(account.accessToken()).rejects.toMatchObject({
    code: 'unavailable',
  })
  expect(account.user()).toEqual(ada)
  renewal = () => new HttpResponse(null, { status: 401 })
  expect(await account.accessToken()).toBeNull()
  expect(account.user()).toBeNull()
})

it('stays signed out when a renewal comes back after signing out', async () => {
  lasts = 0
  const { account, storage } = setup()
  await account.signIn(form)
  const token = account.accessToken()
  await account.signOut()
  expect(await token).toBeNull()
  expect(account.user()).toBeNull()
  expect(storage.length).toBe(0)
  expect(asked).toContain('sign-out')
})
