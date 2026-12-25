/// <reference types="@nativescript/types-android" />
import {
  Application,
  getFileAccess,
  knownFolders,
  path,
  Utils,
  type AndroidActivityResultEventData,
} from '@nativescript/core'
import { openFilePicker } from '@nativescript-community/ui-document-picker'

/** A photo the learner chose or took: its bytes, and a copy in the app's
 * cache for its thumbnail. */
export interface PickedPhoto {
  image: Blob
  path: string
}

/** A PDF the learner chose: its name and bytes. */
export interface PickedPdf {
  name: string
  file: Blob
}

/** Photos of printed music and PDFs into the import: Android's photo picker,
 * its camera app, and the document picker for a PDF. */
export interface PhotoPicker {
  /** several photos; none when the learner backs out */
  choose(): Promise<PickedPhoto[]>
  /** one photo with the camera app; undefined when the learner backs out */
  take(): Promise<PickedPhoto | undefined>
  pdf(): Promise<PickedPdf | undefined>
}

/** The FileProvider authority the manifest declares (export_paths.xml,
 * whose photos/ folder the camera app writes to). */
const AUTHORITY = (context: android.content.Context) =>
  `${context.getPackageName()}.export`
const PICK = 4721
const TAKE = 4722

const folder = () => knownFolders.temp().getFolder('import-photos')
let named = 0
const freshPath = (ext: string) =>
  path.join(folder().path, `${Date.now()}-${++named}.${ext}`)

/** Starts an activity and resolves with its result intent; undefined when
 * the learner backs out. */
function forResult(
  intent: android.content.Intent,
  code: number,
): Promise<android.content.Intent | undefined | null> {
  return new Promise((resolve) => {
    const done = (args: AndroidActivityResultEventData) => {
      if (args.requestCode !== code) return
      Application.android.off('activityResult', done)
      resolve(
        args.resultCode === android.app.Activity.RESULT_OK
          ? (args.intent as android.content.Intent | null)
          : undefined,
      )
    }
    Application.android.on('activityResult', done)
    const activity =
      Application.android.foregroundActivity ??
      Application.android.startActivity
    activity.startActivityForResult(intent, code)
  })
}

// content:// documents come back as a native buffer
async function bytesOf(location: string): Promise<ArrayBuffer> {
  const data: unknown = await getFileAccess().readBufferAsync(location)
  return data instanceof ArrayBuffer
    ? data
    : (ArrayBuffer as unknown as { from(b: unknown): ArrayBuffer }).from(data)
}

/** A chosen image, copied into the cache so its thumbnail can show. */
async function kept(location: string): Promise<PickedPhoto> {
  const bytes = await bytesOf(location)
  const to = freshPath('jpg')
  // the runtime passes an ArrayBuffer to Java as a ByteBuffer
  const out = new java.io.FileOutputStream(to)
  try {
    java.nio.channels.Channels.newChannel(out).write(bytes as never)
  } finally {
    out.close()
  }
  return { image: new Blob([bytes]), path: to }
}

function urisOf(intent: android.content.Intent | null | undefined): string[] {
  if (!intent) return []
  const clip = intent.getClipData()
  if (clip) {
    const uris: string[] = []
    for (let i = 0; i < clip.getItemCount(); i++)
      uris.push(clip.getItemAt(i).getUri().toString())
    return uris
  }
  const one = intent.getData()
  return one ? [one.toString()] : []
}

export function androidPhotoPicker(): PhotoPicker {
  return {
    async choose() {
      let uris: string[]
      if (android.os.Build.VERSION.SDK_INT >= 33) {
        // Android 13's photo picker (MediaStore.ACTION_PICK_IMAGES), newer
        // than the platform types
        const MediaStore = android.provider.MediaStore as unknown as {
          getPickImagesMaxLimit(): number
        }
        const intent = new android.content.Intent(
          'android.provider.action.PICK_IMAGES',
        )
        intent.putExtra(
          'android.provider.extra.PICK_IMAGES_MAX',
          MediaStore.getPickImagesMaxLimit(),
        )
        uris = urisOf(await forResult(intent, PICK))
      } else {
        // before Android 13 the document picker chooses images
        uris = (
          await openFilePicker({
            mimeTypes: ['image/*'],
            multipleSelection: true,
            forceSAF: true,
          })
        ).files
      }
      return Promise.all(uris.map(kept))
    },

    async take() {
      const context = Utils.android.getApplicationContext()
      const dir = new java.io.File(context.getCacheDir(), 'photos')
      dir.mkdirs()
      const shot = new java.io.File(dir, `photo-${Date.now()}.jpg`)
      const uri = androidx.core.content.FileProvider.getUriForFile(
        context,
        AUTHORITY(context),
        shot,
      )
      const Intent = android.content.Intent
      const intent = new Intent(
        android.provider.MediaStore.ACTION_IMAGE_CAPTURE,
      )
      intent.putExtra(android.provider.MediaStore.EXTRA_OUTPUT, uri)
      intent.addFlags(
        Intent.FLAG_GRANT_WRITE_URI_PERMISSION |
          Intent.FLAG_GRANT_READ_URI_PERMISSION,
      )
      const result = await forResult(intent, TAKE)
      if (result === undefined || !shot.exists() || !shot.length())
        return undefined
      const photo = await kept(shot.getAbsolutePath())
      shot.delete()
      return photo
    },

    async pdf() {
      const result = await openFilePicker({
        mimeTypes: ['application/pdf'],
        forceSAF: true,
      })
      const location = result.files[0]
      if (!location) return undefined
      const uri = result.android as android.net.Uri
      return {
        name: displayName(uri) ?? 'document.pdf',
        file: new Blob([await bytesOf(location)], { type: 'application/pdf' }),
      }
    },
  }
}

function displayName(uri: android.net.Uri): string | undefined {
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
  return undefined
}
