import type { Account } from '@piano-staff/core'
import { fakeAccount } from '@piano-staff/platform-fake'
import { standIns } from '@/shared/lib/development-tools'

/** localStorage key of the development switch. e2e/account.spec.ts sets it. */
const FAKE_ACCOUNT_KEY = 'dev:fake-account'

/** Where stand-ins are allowed and with the switch set, an account kept in memory
 * (packages/platform-fake), so the screens run without a backend. */
export function switchedAccount(): Account | undefined {
  if (!standIns) return undefined
  try {
    return localStorage.getItem(FAKE_ACCOUNT_KEY) === null
      ? undefined
      : fakeAccount()
  } catch {
    return undefined
  }
}
