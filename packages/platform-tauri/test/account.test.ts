import { expect, it, vi } from 'vitest'
import { AccountError } from '@piano-staff/core'
import { tauriAccount, type TauriBridge } from '../src'

const ada = { id: 'p1', email: 'ada@x.test', name: 'Ada', token: 't1', expiresIn: 900 }

function setUp(answers: Record<string, unknown>) {
  const invoke = vi.fn(async (command: string, args: { path?: string }) => {
    const answer = answers[args.path ?? command]
    if (answer instanceof Error) throw answer
    return answer
  })
  const kept = new Map<string, string>()
  const go = vi.fn()
  const account = tauriAccount({
    go,
    storage: () => ({
      getItem: (key) => kept.get(key) ?? null,
      setItem: (key, value) => void kept.set(key, value),
      removeItem: (key) => void kept.delete(key),
    }),
    bridge: { core: { invoke } } as unknown as TauriBridge,
  })
  return { account, invoke, go }
}

it('signs in through the Rust side', async () => {
  const { account, invoke } = setUp({
    '/v1/account/sign-in': { status: 200, body: JSON.stringify(ada) },
  })
  await account.signIn({ email: ada.email, password: 'long enough' })
  expect(account.user()).toMatchObject({ id: 'p1', name: 'Ada' })
  expect(await account.accessToken()).toBe('t1')
  expect(invoke.mock.calls).toEqual([
    [
      'account_request',
      {
        method: 'POST',
        path: '/v1/account/sign-in',
        body: '{"email":"ada@x.test","password":"long enough"}',
      },
    ],
  ])
})

it('says when the backend is out of reach', async () => {
  const { account } = setUp({ '/v1/account/sign-in': new Error('offline') })
  const failed = await account
    .signIn({ email: 'a@x.test', password: 'long enough' })
    .catch((error: unknown) => error)
  expect(failed).toBeInstanceOf(AccountError)
  expect((failed as AccountError).code).toBe('unavailable')
})

it('opens Profile as the vendor’s answer says, or stays when a later trip took over', async () => {
  for (const [end, page] of [
    ['signed-in', '/profile?signed-in'],
    ['sign-in=link-google', '/profile?sign-in=link-google'],
    [new Error('no browser'), '/profile?sign-in=failed'],
  ] as const) {
    const { account, go } = setUp({ account_leave: end })
    account.leaveFor('google')
    await vi.waitFor(() => expect(go).toHaveBeenCalledWith(page))
  }
  const { account, go } = setUp({ account_leave: null })
  account.leaveFor('google')
  await new Promise((resolve) => setTimeout(resolve))
  expect(go).not.toHaveBeenCalled()
})
