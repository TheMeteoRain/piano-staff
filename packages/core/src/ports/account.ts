/** The person signed in to the sync account on this device. */
export interface AccountUser {
  /** the sign-in server's permanent id for the person; their name and email
   * can change, this cannot */
  id: string
  email: string
  name: string
  /** may use the developer pages; given on the server */
  developer?: boolean
}

/** localStorage key under which the web app keeps who is signed in: an
 * AccountUser as JSON. Read when the app starts, before any adapter. */
export const ACCOUNT_KEY = 'account'

/** Who else can say who someone is. */
export type AccountVendor = 'google' | 'apple'

/** What this backend offers beside a password. */
export interface AccountOptions {
  vendors: AccountVendor[]
  /** a forgotten password can be replaced */
  forgot: boolean
}

/** The optional sync account: registering, signing in and out, and the
 * token the backend asks for. The app works the same signed out. */
export interface Account {
  /** Who is signed in on this device, or null. */
  user(): AccountUser | null
  /** Calls `listener` when someone signs in or out; returns a function
   * that stops it. */
  watch(listener: (user: AccountUser | null) => void): () => void
  /** Makes a new account and signs in to it. Rejects with AccountError. */
  register(form: {
    email: string
    name: string
    password: string
  }): Promise<void>
  /** Rejects with AccountError `wrong-password` (with the tries left) or
   * `too-many-tries` (with how long to wait). */
  signIn(form: { email: string; password: string }): Promise<void>
  options(): Promise<AccountOptions>
  /** Leaves the app for the vendor's page. The person comes back to
   * `/profile?signed-in`, or `/profile?sign-in=<why>` when it didn't work. */
  leaveFor(vendor: AccountVendor): void
  /** After coming back from a vendor: finds out who is signed in. */
  arrive(): Promise<void>
  /** After coming back to `/profile?sign-in=link-<vendor>`: the email
   * of the account that is there already. Signing in to it with its password
   * lets the vendor open it too. Null when it has been too long. */
  linking(): Promise<string | null>
  /** Mails a code to the email, if it has an account; it doesn't say. */
  forgotPassword(email: string): Promise<void>
  /** Takes the code mailed last. Rejects with `wrong-code` or
   * `code-expired`. */
  enterCode(code: string): Promise<void>
  /** After `enterCode`: sets the password, signs in here and out
   * everywhere else. */
  newPassword(password: string): Promise<void>
  /** Signs out on this device; the library stays. */
  signOut(): Promise<void>
  /** Deletes the account and what is synced to it, everywhere but on the
   * person's devices, and signs out. Rejects with `unavailable`. */
  deleteAccount(): Promise<void>
  /** A token the backend accepts, renewed when it has run out; null when
   * signed out, also when the sign-in has ended on the server. */
  accessToken(): Promise<string | null>
}

export type AccountErrorCode =
  | 'email-taken'
  | 'invalid-email'
  | 'invalid-name'
  | 'password-too-short'
  | 'password-too-long'
  /** known from a leak of another site's passwords */
  | 'password-leaked'
  | 'password-like-email'
  | 'registration-off'
  | 'wrong-password'
  | 'too-many-tries'
  | 'wrong-code'
  /** the code ran out, or was wrong too many times */
  | 'code-expired'
  /** Google or Apple didn't sign them in, or they changed their mind */
  | 'vendor-failed'
  /** the backend can't be reached, or refused */
  | 'unavailable'

export class AccountError extends Error {
  override name = 'AccountError'
  constructor(
    readonly code: AccountErrorCode,
    /** `triesLeft` with wrong-password, `retryAfter` in seconds with
     * too-many-tries */
    readonly details: { triesLeft?: number; retryAfter?: number } = {},
  ) {
    super(code)
  }
}
