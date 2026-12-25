import { AccountError, type Account, type AccountUser } from '@piano-staff/core'

/** Account kept in memory: signIn takes any password but "wrong" and
 * "locked"; register
 * refuses an email used before. The mailed code is 123456. */
export function fakeAccount(id = 'person-1'): Account {
  let user: AccountUser | null = null
  let forgotten = ''
  const emails = new Set<string>()
  const listeners = new Set<(user: AccountUser | null) => void>()
  const set = (next: AccountUser | null) => {
    user = next
    for (const listener of listeners) listener(user)
  }
  return {
    user: () => user,
    watch(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    async register({ email, name }) {
      if (emails.has(email)) throw new AccountError('email-taken')
      emails.add(email)
      set({ id, email, name })
    },
    async signIn({ email, password }) {
      if (password === 'wrong')
        throw new AccountError('wrong-password', { triesLeft: 4 })
      if (password === 'locked')
        throw new AccountError('too-many-tries', { retryAfter: 900 })
      set({ id, email, name: 'Ada' })
    },
    options: async () => ({ vendors: ['google', 'apple'], forgot: true }),
    leaveFor() {},
    arrive: async () => set({ id, email: 'ada@example.com', name: 'Ada' }),
    linking: async () => 'ada@example.com',
    async forgotPassword(email) {
      forgotten = email
    },
    async enterCode(code) {
      if (code !== '123456') throw new AccountError('wrong-code')
    },
    newPassword: async () => set({ id, email: forgotten, name: 'Ada' }),
    signOut: async () => set(null),
    deleteAccount: async () => set(null),
    accessToken: async () => (user ? `token-for-${user.id}` : null),
  }
}
