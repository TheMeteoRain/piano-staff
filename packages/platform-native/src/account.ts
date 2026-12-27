/// <reference types="@nativescript/types-android" />
import {
  AndroidApplication,
  Application,
  ApplicationSettings,
  File,
  path,
  Utils,
} from '@nativescript/core'
import {
  AccountError,
  type Account,
  type AccountErrorCode,
  type AccountVendor,
} from '@piano-staff/core'
import { httpAccount } from '@piano-staff/platform-web/account'

/** Something small kept for the app alone. */
export interface Keeper {
  read(): string | undefined
  /** undefined forgets it */
  write(value: string | undefined): void
}

/** `fetch` that keeps the backend's sign-in as a browser would: sends the
 * `session` cookie with each request, and takes the one an answer sets.
 * `link` is the form that joins a vendor to an account, once there is one. */
export const sessionFetch =
  (keeper: Keeper, link: () => string | undefined = () => undefined): typeof fetch =>
  async (url, init) => {
    const cookies = Object.entries({ session: keeper.read(), link: link() })
      .filter(([, value]) => value)
      .map(([name, value]) => `${name}=${value}`)
    // signed out on this phone even when the backend can't be reached
    if (String(url).endsWith('/sign-out')) keeper.write(undefined)
    const response = await fetch(url, {
      ...init,
      headers: {
        ...(init?.headers as Record<string, string>),
        ...(cookies.length && { cookie: cookies.join('; ') }),
      },
    })
    const set = /(?:^|,\s*)session=([^;,]*)/.exec(
      response.headers.get('set-cookie') ?? '',
    )
    if (set) keeper.write(set[1] || undefined)
    return response
  }

/** A file only the app can read, and that Android leaves out of backups and
 * moves to a new phone. */
function privateFile(name: string): Keeper {
  const file = () =>
    path.join(
      Utils.android
        .getApplicationContext()
        .getNoBackupFilesDir()
        .getAbsolutePath(),
      name,
    )
  return {
    read: () =>
      File.exists(file())
        ? File.fromPath(file()).readTextSync() || undefined
        : undefined,
    write(value) {
      if (value) File.fromPath(file()).writeTextSync(value)
      else if (File.exists(file())) File.fromPath(file()).removeSync()
    },
  }
}

/** How a trip to a vendor ended: signed in, an account to connect it to with
 * its password, or why not. */
export type VendorReturn =
  | { is: 'signed-in' }
  | { is: 'link'; vendor: AccountVendor; email: string }
  | { is: 'refused'; why: AccountErrorCode }

export interface NativeAccount extends Account {
  /** Calls `listener` when a trip to a vendor ends, and at once with one that
   * ended before anyone listened. Returns a function that stops it. */
  onReturn(listener: (end: VendorReturn) => void): () => void
}

/** What a trip needs: opening the browser, and the links it comes back by. */
export interface Trips {
  open(url: string): void
  onLink(listener: (link: string) => void): void
  /** kept, as Android may end the app while the browser is in front */
  secret: Keeper
}

const WHY: Record<string, AccountErrorCode> = {
  'too-many': 'too-many-tries',
}

/** Account against the backend, in an app: the sign-in is kept in `session`,
 * and vendors open in the system's browser. The app keeps a secret as it
 * leaves; the link back brings a code that only works with it, so a link
 * another app catches or makes up signs nobody in. */
export function appAccount(
  options: { readonly api: string },
  session: Keeper,
  storage: () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
  trips: Trips,
): NativeAccount {
  let link: string | undefined
  const request = sessionFetch(session, () => link)
  const account = httpAccount({
    get api() {
      return options.api
    },
    fetch: request,
    storage,
  })
  const listeners = new Set<(end: VendorReturn) => void>()
  let missed: VendorReturn | undefined
  function tell(end: VendorReturn) {
    if (!listeners.size) missed = end
    for (const listener of listeners) listener(end)
  }
  const refuse = (error: unknown) =>
    tell({
      is: 'refused',
      why: error instanceof AccountError ? error.code : 'unavailable',
    })

  async function send(path: string, body: object = {}) {
    const response = await request(`${options.api}/v1/account/app/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => {
      throw new AccountError('unavailable')
    })
    if (response.ok) return response
    throw new AccountError(
      response.status === 429
        ? 'too-many-tries'
        : response.status === 401
          ? 'vendor-failed'
          : 'unavailable',
    )
  }

  async function back(url: string) {
    const query = new Map(
      (url.split('?')[1] ?? '')
        .split('&')
        .map((pair) => pair.split('=').map(decodeURIComponent) as [string, string]),
    )
    const secret = trips.secret.read()
    trips.secret.write(undefined)
    // nobody left from here
    if (!secret) return
    const code = query.get('code')
    if (code) {
      await send('arrive', { secret, code })
      await account.arrive()
      return tell({ is: 'signed-in' })
    }
    const why = query.get('sign-in') ?? ''
    const vendor = /^link-(google|apple)$/.exec(why)?.[1] as
      | AccountVendor
      | undefined
    if (!vendor) throw new AccountError(WHY[why] ?? 'vendor-failed')
    link = query.get('flow')
    const email = await account.linking().catch(() => null)
    if (!email) throw new AccountError('vendor-failed')
    tell({ is: 'link', vendor, email })
  }
  trips.onLink((url) => void back(url).catch(refuse))

  return {
    ...account,
    async signIn(form) {
      await account.signIn(form)
      link = undefined
    },
    leaveFor(vendor) {
      void (async () => {
        const answer = await send(`with/${vendor}`)
        const { flow, secret } = (await answer.json()) as {
          flow: string
          secret: string
        }
        trips.secret.write(secret)
        trips.open(
          `${options.api}/v1/account/with/${vendor}?flow=${encodeURIComponent(flow)}`,
        )
      })().catch(refuse)
    },
    onReturn(listener) {
      listeners.add(listener)
      if (missed) listener(missed)
      missed = undefined
      return () => void listeners.delete(listener)
    },
  }
}

/** The links Android opens the app with (App_Resources' manifest). */
function onAppLink(listener: (link: string) => void) {
  // told of the intent that starts the app too
  Application.android.on(AndroidApplication.activityNewIntentEvent, (e) => {
    const intent = e.intent as android.content.Intent
    const link = intent.getData()?.toString()
    if (!link?.startsWith('musicalsight://account')) return
    // not again when the screen is made anew
    intent.setData(null as never)
    listener(link)
  })
}

/** Storage in the app's settings. */
export const settingsStorage = (): Pick<
  Storage,
  'getItem' | 'setItem' | 'removeItem'
> => ({
  getItem: (key) => ApplicationSettings.getString(key) ?? null,
  setItem: (key, value) => ApplicationSettings.setString(key, value),
  removeItem: (key) => ApplicationSettings.remove(key),
})

/** Who is signed in is kept in the app's settings, so the app knows it
 * offline. */
export const nativeAccount = (options: { readonly api: string }) =>
  appAccount(
    options,
    privateFile('session'),
    settingsStorage,
    {
      open: (url) => void Utils.openUrl(url),
      onLink: onAppLink,
      secret: privateFile('leaving'),
    },
  )
