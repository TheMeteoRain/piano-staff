import type { AccountError, AccountErrorCode } from '@piano-staff/core'

export interface AccountProblem {
  message: string
  /** the field it is about; none when it is about no field */
  field?: 'name' | 'email' | 'password' | 'code'
}

const PROBLEMS: Record<AccountErrorCode, AccountProblem> = {
  'email-taken': {
    field: 'email',
    message: 'That email already has an account. Sign in to it instead.',
  },
  'invalid-email': {
    field: 'email',
    message: 'That doesn’t look like an email address.',
  },
  'invalid-name': {
    field: 'name',
    message: 'Fill in your name, at most 64 characters.',
  },
  'password-too-short': {
    field: 'password',
    message: 'Use at least 8 characters.',
  },
  'password-too-long': { field: 'password', message: 'Use a shorter password.' },
  'password-leaked': {
    field: 'password',
    message: 'That password is known from a leak elsewhere. Choose another.',
  },
  'password-like-email': {
    field: 'password',
    message: 'That password is too close to your email.',
  },
  'registration-off': { message: 'New accounts are closed for now.' },
  'wrong-password': {
    field: 'password',
    message: 'That email and password don’t match.',
  },
  'too-many-tries': { message: 'Too many tries.' },
  'wrong-code': { field: 'code', message: 'That code isn’t right.' },
  'code-expired': { message: 'That code no longer works. Ask for a new one.' },
  'vendor-failed': {
    message: 'That didn’t sign you in. Try again, or use your password.',
  },
  unavailable: {
    message: 'Can’t reach the server. Check your connection and try again.',
  },
}

const some = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`

/** What to tell the person about a refusal, and where. `known`: they typed
 * only the password. */
export function accountProblem(
  { code, details }: AccountError,
  known = false,
): AccountProblem {
  const { field } = PROBLEMS[code]
  const message =
    known && code === 'wrong-password'
      ? 'That isn’t this account’s password.'
      : PROBLEMS[code].message
  const { triesLeft, retryAfter } = details
  let more = ''
  if (code === 'wrong-password' && triesLeft)
    more = ` ${some(triesLeft, 'try', 'tries')} left.`
  if (code === 'too-many-tries' && retryAfter)
    more = ` You can try again in ${some(Math.ceil(retryAfter / 60), 'minute', 'minutes')}.`
  return { field, message: message + more }
}
