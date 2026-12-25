/// <reference types="@nativescript/types-android" />
import { getFileAccess, Utils } from '@nativescript/core'
import { openFilePicker } from '@nativescript-community/ui-document-picker'
import type { FilePicker } from '@piano-staff/core'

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

/** The system document picker. Any file can be picked (the platforms know
 * no type for .mxl or .musicxml); the import checks it is a score. */
export function documentFilePicker(): FilePicker {
  return {
    async pick() {
      const result = await openFilePicker({ forceSAF: true })
      const location = result.files[0]
      if (!location) return undefined
      const name = __ANDROID__
        ? androidName(result.android as android.net.Uri)
        : location.split('/').pop()!
      return {
        name,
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
    },
  }
}
