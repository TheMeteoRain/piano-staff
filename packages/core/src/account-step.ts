import type { AccountVendor } from './ports/account'

/** The account window's steps: `link` joins Google or Apple to an account,
 * the last three replace a forgotten password. */
export type AccountStep =
  'sign-in' | 'register' | 'link' | 'forgot' | 'code' | 'new-password'

/** The account that is there already, and who can be joined to it. */
export interface AccountLink {
  email: string
  vendor: AccountVendor
}

export const VENDOR_NAMES: Record<AccountVendor, string> = {
  google: 'Google',
  apple: 'Apple',
}
