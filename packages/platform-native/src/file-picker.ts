/// <reference types="@nativescript/types-android" />
import {
  AndroidApplication,
  Application,
  getFileAccess,
  Utils,
} from '@nativescript/core'
import { openFilePicker } from '@nativescript-community/ui-document-picker'
import type { ChosenFile, FilePicker } from '@piano-staff/core'

/** The file's name as the document provider shows it. */
function androidName(uri: android.net.Uri): string {
  const cursor = Utils.android
    .getApplicationContext()
    .getContentResolver()
    .query(uri, null as never, null as never, null as never, null as never)
  try {
    if (cursor?.moveToFirst()) {
      const column = cursor.getColumnIndex(
        android.provider.OpenableColumns.DISPLAY_NAME,
      )
      if (column >= 0) return cursor.getString(column)
    }
  } finally {
    cursor?.close()
  }
  return uri.getLastPathSegment() ?? 'score'
}

/** The document at an address. */
function documentAt(location: string): ChosenFile {
  return {
    name: __ANDROID__
      ? androidName(android.net.Uri.parse(location))
      : location.split('/').pop()!,
    async read() {
      // content:// documents come back as a native buffer on Android
      const data: unknown = await getFileAccess().readBufferAsync(location)
      return data instanceof ArrayBuffer
        ? data
        : (
            ArrayBuffer as unknown as { from(b: unknown): ArrayBuffer }
          ).from(data)
    },
  }
}

/** The system document picker. Any file can be picked (the platforms know
 * no type for .mxl or .musicxml); the import checks it is a score. */
export function documentFilePicker(): FilePicker {
  const choose = async (multipleSelection: boolean) =>
    (await openFilePicker({ forceSAF: true, multipleSelection })).files.map(
      documentAt,
    )
  return {
    pick: async () => (await choose(false))[0],
    pickSeveral: () => choose(true),
  }
}

/** The score files another app opens this one with or shares to it
 * (App_Resources' manifest). Files that come before anyone listens wait.
 * Create it as the app starts, to hear of the intent that starts it. */
export function androidOpenedFiles(): (
  onFile: (file: ChosenFile) => void,
) => () => void {
  let waiting: ChosenFile[] = []
  let listener: ((file: ChosenFile) => void) | undefined
  Application.android?.on(AndroidApplication.activityNewIntentEvent, (e) => {
    const { Intent } = android.content
    const intent = e.intent as android.content.Intent
    // from the list of recent apps Android repeats the intent it had
    if (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) return
    const shared = intent.getAction() === Intent.ACTION_SEND
    const uri = shared
      ? (intent.getParcelableExtra(
          Intent.EXTRA_STREAM,
        ) as android.net.Uri | null)
      : intent.getData()
    if (!uri || !/^(content|file)$/.test(uri.getScheme() ?? '')) return
    // not again when the screen is made anew
    intent.setData(null as never)
    intent.removeExtra(Intent.EXTRA_STREAM)
    const file = documentAt(uri.toString())
    if (listener) listener(file)
    else waiting.push(file)
  })
  return (onFile) => {
    listener = onFile
    for (const file of waiting) onFile(file)
    waiting = []
    return () => {
      if (listener === onFile) listener = undefined
    }
  }
}
