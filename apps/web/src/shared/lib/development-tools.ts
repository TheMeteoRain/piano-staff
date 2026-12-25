import { ACCOUNT_KEY, type AccountUser } from '@piano-staff/core'

/** Who is signed in, as kept from the last visit. */
export function keptUser(): AccountUser | null {
  try {
    return JSON.parse(localStorage.getItem(ACCOUNT_KEY) ?? 'null')
  } catch {
    return null
  }
}

/** Whether this is a developer's app: the signed-in account has the
 * developer permission, or the build was made with DEVELOPMENT_TOOLS=true
 * (the end-to-end tests). Read once, so the app starts again when it changes
 * (Profile). It only shows and hides pages: a browser's storage can be
 * edited, so what must be kept from others has to be refused by the backend. */
export const developmentTools =
  import.meta.env.DEVELOPMENT_TOOLS === 'true' || !!keptUser()?.developer

/** Whether the app may be switched to stand-ins (app/fake-*.ts). Release
 * builds leave them out. */
export const standIns =
  import.meta.env.DEV || import.meta.env.DEVELOPMENT_TOOLS === 'true'
