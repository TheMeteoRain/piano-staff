import { expect, it, vi } from 'vitest'

let told: (e: { intent: unknown }) => void = () => {}
vi.mock('@nativescript/core', () => ({
  AndroidApplication: { activityNewIntentEvent: 'activityNewIntent' },
  Application: {
    android: { on: (_: string, listener: typeof told) => (told = listener) },
  },
  Utils: {
    android: {
      getApplicationContext: () => ({
        getContentResolver: () => ({ query: () => null }),
      }),
    },
  },
}))
vi.mock('@nativescript-community/ui-document-picker', () => ({}))
const { androidOpenedFiles } = await import('../src/file-picker')

const uri = (address: string) => ({
  toString: () => address,
  getScheme: () => address.split(':')[0],
  getLastPathSegment: () => address.split('/').pop(),
})
const Intent = {
  ACTION_SEND: 'SEND',
  EXTRA_STREAM: 'STREAM',
  FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY: 0x100000,
}
vi.stubGlobal('__ANDROID__', true)
vi.stubGlobal('android', {
  content: { Intent },
  net: { Uri: { parse: uri } },
  provider: { OpenableColumns: { DISPLAY_NAME: 'name' } },
})

const intent = (action: string, address: string, flags = 0) => {
  let there: unknown = uri(address)
  const sent = action === Intent.ACTION_SEND
  return {
    getFlags: () => flags,
    getAction: () => action,
    getData: () => (sent ? null : there),
    getParcelableExtra: () => (sent ? there : null),
    setData: () => sent || (there = null),
    removeExtra: () => sent && (there = null),
  }
}

it('keeps the file the app was started with, and takes later ones once', () => {
  const listen = androidOpenedFiles()
  const names: string[] = []
  told({ intent: intent('VIEW', 'content://files/first.mxl') })
  const stop = listen((file) => names.push(file.name))
  expect(names).toEqual(['first.mxl'])

  const shared = intent('SEND', 'content://files/second.musicxml')
  told({ intent: shared })
  told({ intent: shared })
  expect(names).toEqual(['first.mxl', 'second.musicxml'])

  // the sign-in's link, and an intent repeated from the recent apps
  told({ intent: intent('VIEW', 'musicalsight://account') })
  told({ intent: intent('VIEW', 'content://files/old.mxl', 0x100000) })
  expect(names).toHaveLength(2)
  stop()
})
