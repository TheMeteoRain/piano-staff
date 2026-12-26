import {
  ACCOUNT_KEY as KEPT,
  AccountError,
  type Account,
  type AccountErrorCode,
  type AccountOptions,
  type AccountUser,
} from '@piano-staff/core'

export interface HttpAccountOptions {
  /** the backend's address, on the app's own origin: the sign-in is kept in
   * a cookie the browser sends only there and no script can read */
  api: string
  storage?: () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
  /** leaves the app for another page */
  go?: (to: string) => void
  /** makes the requests, where no browser keeps the cookie */
  fetch?: typeof fetch
}

interface SignedIn extends AccountUser {
  token: string
  expiresIn: number
}

const CODES: Record<string, AccountErrorCode> = {
  email_taken: 'email-taken',
  invalid_email: 'invalid-email',
  invalid_name: 'invalid-name',
  password_too_short: 'password-too-short',
  password_too_long: 'password-too-long',
  password_leaked: 'password-leaked',
  password_like_email: 'password-like-email',
  registration_off: 'registration-off',
  wrong_password: 'wrong-password',
  too_many_tries: 'too-many-tries',
  wrong_code: 'wrong-code',
  code_expired: 'code-expired',
  // the session of the mailed code is over
  not_signed_in: 'code-expired',
}

/** Account against the backend (apps/api, account.rs). Who is signed in is
 * kept in localStorage, so the app knows it offline; the access token lives
 * in memory. */
export function httpAccount(options: HttpAccountOptions): Account {
  const storage = options.storage ?? (() => localStorage)
  const request: typeof fetch = (...call) => (options.fetch ?? fetch)(...call)
  const listeners = new Set<(user: AccountUser | null) => void>()

  const stored = (): AccountUser | null => {
    try {
      return JSON.parse(storage().getItem(KEPT) ?? 'null') as AccountUser | null
    } catch {
      return null // unreadable or refused storage: signed out
    }
  }
  let user = stored()
  // false when storage refused it: signed in for this visit only
  let saved = true
  let access: { token: string; until: number } | null = null
  // the mailed code belongs to it
  let recovery = ''
  let renewing: Promise<string | null> | null = null

  function keep(next: AccountUser | null) {
    const changed = next?.id !== user?.id
    user = next
    if (!next) access = null
    try {
      if (next) storage().setItem(KEPT, JSON.stringify(next))
      else storage().removeItem(KEPT)
      saved = true
    } catch {
      saved = false
    }
    if (changed) for (const listener of listeners) listener(next)
  }

  const post = (path: string, body?: object) =>
    request(`${options.api}/v1/account/${path}`, {
      method: 'POST',
      credentials: 'same-origin',
      // signing out also reaches the server when the page closes at once
      keepalive: path === 'sign-out',
      ...(body && {
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    }).catch(() => {
      throw new AccountError('unavailable')
    })

  function enter({ token, expiresIn, id, email, name, developer }: SignedIn) {
    keep({ id, email, name, ...(developer && { developer }) })
    access = { token, until: Date.now() + expiresIn * 1000 }
  }

  async function ask<Answer>(path: string, form: object): Promise<Answer> {
    const response = await post(path, form)
    const body = (await response.json().catch(() => ({}))) as {
      error?: string
      left?: number
      retryAfter?: number
    }
    if (response.ok) return body as Answer
    throw new AccountError(CODES[body.error ?? ''] ?? 'unavailable', {
      triesLeft: body.left,
      retryAfter: body.retryAfter,
    })
  }

  async function send(path: string, form: object) {
    const got = await ask<SignedIn>(path, form)
    if (!got.token) throw new AccountError('unavailable')
    enter(got)
  }

  async function renew(): Promise<string | null> {
    const asked = user?.id
    const response = await post('token')
    if (response.status !== 401 && !response.ok)
      throw new AccountError('unavailable')
    const got = response.ok ? ((await response.json()) as SignedIn) : null
    // signed out, or in as someone else, meanwhile, here or in another tab
    if ((saved ? stored() : user)?.id !== asked) return null
    // refused: the sign-in ended on the server
    if (!got) keep(null)
    else enter(got)
    return got?.token ?? null
  }

  return {
    user: () => user,
    watch(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    register: (form) => send('register', form),
    signIn: (form) => send('sign-in', form),

    async options() {
      const response = await request(`${options.api}/v1/account/options`)
      if (!response.ok) throw new AccountError('unavailable')
      return (await response.json()) as AccountOptions
    },
    leaveFor: (vendor) =>
      (options.go ?? ((to) => location.assign(to)))(
        `${options.api}/v1/account/with/${vendor}`,
      ),
    async arrive() {
      if (!(await renew())) throw new AccountError('vendor-failed')
    },

    async linking() {
      const response = await request(`${options.api}/v1/account/link`)
      if (!response.ok) return null
      return ((await response.json()) as { email: string }).email
    },

    async forgotPassword(email) {
      recovery = (await ask<{ flow: string }>('forgot', { email })).flow
    },
    enterCode: (code) => ask('code', { flow: recovery, code }),
    newPassword: (password) => send('password', { password }),

    async signOut() {
      keep(null)
      // signed out on this device either way
      await post('sign-out').catch(() => {})
    },

    async deleteAccount() {
      const response = await request(`${options.api}/v1/account`, {
        method: 'DELETE',
        credentials: 'same-origin',
      }).catch(() => null)
      if (!response?.ok) throw new AccountError('unavailable')
      keep(null)
    },

    async accessToken() {
      // another tab may have signed out, or in as someone else
      if (saved) {
        const now = stored()
        if (now?.id !== user?.id) {
          access = null
          keep(now)
        }
      }
      if (!user) return null
      if (access && access.until - Date.now() > 30_000) return access.token
      renewing ??= renew().finally(() => (renewing = null))
      return renewing
    },
  }
}
