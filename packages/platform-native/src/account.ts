/// <reference types="@nativescript/types-android" />
import { ApplicationSettings, File, path, Utils } from '@nativescript/core'
import type { Account } from '@piano-staff/core'
import { httpAccount } from '@piano-staff/platform-web/account'

/** Where the sign-in is kept. */
export interface SessionKeeper {
  read(): string | undefined
  /** undefined forgets it */
  write(session: string | undefined): void
}

/** `fetch` that keeps the backend's sign-in as a browser would: sends the
 * `session` cookie with each request, and takes the one an answer sets. */
export const sessionFetch =
  (keeper: SessionKeeper): typeof fetch =>
  async (url, init) => {
    const session = keeper.read()
    const response = await fetch(url, {
      ...init,
      headers: {
        ...(init?.headers as Record<string, string>),
        ...(session && { cookie: `session=${session}` }),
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
function privateFile(name: string): SessionKeeper {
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
    write(session) {
      if (session) File.fromPath(file()).writeTextSync(session)
      else if (File.exists(file())) File.fromPath(file()).removeSync()
    },
  }
}

/** Account against the backend. Who is signed in is kept in the app's
 * settings, so the app knows it offline. */
export const nativeAccount = (options: { readonly api: string }): Account =>
  httpAccount({
    get api() {
      return options.api
    },
    fetch: sessionFetch(privateFile('session')),
    storage: () => ({
      getItem: (key) => ApplicationSettings.getString(key) ?? null,
      setItem: (key, value) => ApplicationSettings.setString(key, value),
      removeItem: (key) => ApplicationSettings.remove(key),
    }),
  })
