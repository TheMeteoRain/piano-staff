// Remembers which page the person left to sign in, to go back there after.
const KEY = 'sign-in-return'

export const rememberPage = () => sessionStorage.setItem(KEY, location.pathname)

/** The page remembered, once. */
export function pageLeft(): string | null {
  const path = sessionStorage.getItem(KEY)
  sessionStorage.removeItem(KEY)
  return path
}
