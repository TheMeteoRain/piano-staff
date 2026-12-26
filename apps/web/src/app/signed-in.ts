import type { Account, Preferences } from '@piano-staff/core'
import {
  httpPhotoReader,
  httpSyncServer,
  indexedDbSyncStore,
} from '@piano-staff/platform-web'
import { rememberPage } from '@/shared/lib/sign-in-return'

// What the backend at `api` does for signed-in people, in the browser and in
// the desktop app.

/** Maestro reads photos and PDFs. */
export const maestro = (api: string, account: Account) =>
  httpPhotoReader({
    api,
    account,
    // Profile signs in and comes back to the page left; this
    // one is gone by then, so nothing waits for the answer
    signIn() {
      rememberPage()
      location.assign('/profile?sign-in')
      return new Promise<void>(() => {})
    },
  })

/** The account's music on every device. */
export const accountSync = (
  api: string,
  account: Account,
  preferences: Preferences,
) => ({
  store: indexedDbSyncStore(preferences),
  server: httpSyncServer({ api }, account),
})
