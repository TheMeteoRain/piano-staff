/// <reference types="@nativescript/types-android" />
import {
  Application,
  Utils,
  type AndroidActivityResultEventData,
} from '@nativescript/core'
import { openFilePicker } from '@nativescript-community/ui-document-picker'
import { scanned, scanner } from './scanner'
import { bytesOf, freshPath, jpegOf, writeBytes } from './pictures'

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
  /** Google's document scanner, for several photos unless only `one` is
   * wanted, or one photo with the camera app where there is no scanner; none
   * when the learner backs out */
  take(one?: boolean): Promise<PickedPhoto[]>
  pdf(): Promise<PickedPdf | undefined>
  /** a picture chosen as a file */
  from(file: { name: string; read(): Promise<ArrayBuffer> }): Promise<PickedPhoto>
}

/** The FileProvider authority the manifest declares (export_paths.xml,
 * whose photos/ folder the camera app writes to). */
const AUTHORITY = (context: android.content.Context) =>
  `${context.getPackageName()}.export`
const PICK = 4721
const TAKE = 4722
const SCAN = 4723

const activity = (): android.app.Activity =>
  Application.android.foregroundActivity ??
  Application.android.startActivity

/** Starts an activity and resolves with its result intent; undefined when
 * the learner backs out. */
function forResult(
  intent: android.content.Intent | android.content.IntentSender,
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
    if (intent instanceof android.content.Intent)
      activity().startActivityForResult(intent, code)
    else
      activity().startIntentSenderForResult(
        intent,
        code,
        null as never,
        0,
        0,
        0,
      )
  })
}

/** what the backend reads as it is; Android also takes HEIC photos */
const READ_AS_IS = ['image/jpeg', 'image/png', 'image/webp']
const MAX_WIDTH = 3000

/** A chosen image, copied into the cache so its thumbnail can show, as a
 * JPEG when the backend can't read its kind. */
async function kept(uri: string): Promise<PickedPhoto> {
  const type = Utils.android
    .getApplicationContext()
    .getContentResolver()
    .getType(android.net.Uri.parse(uri))
  const path = freshPath('.jpg')
  if (type && !READ_AS_IS.includes(type)) {
    await jpegOf(uri, path, MAX_WIDTH)
    return { image: new Blob([await bytesOf(path)], { type: 'image/jpeg' }), path }
  }
  const bytes = await bytesOf(uri)
  writeBytes(path, bytes)
  return { image: new Blob([bytes], { type: type ?? 'image/jpeg' }), path }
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

    async take(one) {
      const start = await scanner(activity(), one ? 1 : undefined).catch(
        (error: unknown) => {
          console.warn('No document scanner here', error)
        },
      )
      if (start) {
        const pages = await forResult(start, SCAN)
        return pages ? Promise.all(scanned(pages).map(kept)) : []
      }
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
        return []
      const photo = await kept(uri.toString())
      shot.delete()
      return [photo]
    },

    async from(file) {
      const to = freshPath()
      writeBytes(to, await file.read())
      try {
        const path = freshPath('.jpg')
        await jpegOf(`file://${to}`, path, MAX_WIDTH)
        return {
          image: new Blob([await bytesOf(path)], { type: 'image/jpeg' }),
          path,
        }
      } finally {
        new java.io.File(to).delete()
      }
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
