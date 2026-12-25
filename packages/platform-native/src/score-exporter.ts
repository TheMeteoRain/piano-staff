/// <reference types="@nativescript/types-android" />
import { Application, Utils } from '@nativescript/core'
// fflate's browser build: its Node build needs worker_threads
import { zipSync, type Zippable } from 'fflate/browser'
import type { SavedFile, ScoreExporter } from '@piano-staff/core'
import { base64, fromBase64, type ScoreWebView } from './score-webview-host'

/** The FileProvider authority the app's manifest declares for shared
 * files (App_Resources: res/xml/export_paths.xml). */
const AUTHORITY = (context: android.content.Context) =>
  `${context.getPackageName()}.export`

const bufferOf = (data: Uint8Array) =>
  data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)

/** Writes a file's bytes, part by part, to a Java output stream; the runtime
 * passes an ArrayBuffer as a ByteBuffer. */
function write(out: java.io.OutputStream, { data }: SavedFile) {
  try {
    const channel = java.nio.channels.Channels.newChannel(out)
    for (const part of Array.isArray(data) ? data : [data])
      channel.write(bufferOf(part) as never)
  } finally {
    out.close()
  }
}

/**
 * ScoreExporter on Android: the files are made in the hidden score WebView
 * by the browser exporter (score-webview/page.ts, window.score.export), so
 * every format the web makes is made here the same way; a .zip is packed
 * here. Saving puts the file in Downloads; sharing hands it to the system
 * share sheet through the app's FileProvider.
 */
export function webViewScoreExporter(view: ScoreWebView): ScoreExporter {
  return {
    async export(file, format, options) {
      const made = await view.call<
        { name: string; type: string; data: string }[]
      >('export', base64(file), format, options)
      return made.map((f) => ({
        ...f,
        data: new Uint8Array(fromBase64(f.data)),
      }))
    },

    async zip(name, files) {
      const entries: Zippable = {}
      for (const f of files)
        // text compresses well; PDF and PNG are compressed already
        entries[f.name] = [
          f.data,
          { level: /xml|mei|svg/.test(f.type) ? 6 : 0 },
        ]
      return { name, data: zipSync(entries), type: 'application/zip' }
    },

    async save(file: SavedFile) {
      const context = Utils.android.getApplicationContext()
      if (android.os.Build.VERSION.SDK_INT >= 29) {
        const values = new android.content.ContentValues()
        const columns = android.provider.MediaStore.MediaColumns
        values.put(columns.DISPLAY_NAME, file.name)
        values.put(columns.MIME_TYPE, file.type)
        values.put(
          columns.RELATIVE_PATH,
          android.os.Environment.DIRECTORY_DOWNLOADS,
        )
        const resolver = context.getContentResolver()
        const uri = resolver.insert(
          android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI,
          values,
        )
        if (!uri) throw new Error('Downloads would not take the file')
        write(resolver.openOutputStream(uri)!, file)
        return
      }
      // shortcut: before Android 10 the file goes to the app's own
      // Download folder, which needs no storage permission; ask for the
      // permission and write to the shared Downloads if older phones matter
      const dir = context.getExternalFilesDir(
        android.os.Environment.DIRECTORY_DOWNLOADS,
      )!
      write(
        new java.io.FileOutputStream(new java.io.File(dir, file.name)),
        file,
      )
      return 'app-folder'
    },

    canShare: () => true,

    async share(file) {
      const context = Utils.android.getApplicationContext()
      const dir = new java.io.File(context.getCacheDir(), 'export')
      dir.mkdirs()
      // the last shared files are dropped; the share sheet has read them
      const old = dir.listFiles()
      for (let i = 0; i < (old?.length ?? 0); i++) old![i]!.delete()
      const target = new java.io.File(dir, file.name)
      write(new java.io.FileOutputStream(target), file)
      const uri = androidx.core.content.FileProvider.getUriForFile(
        context,
        AUTHORITY(context),
        target,
      )
      const Intent = android.content.Intent
      const send = new Intent(Intent.ACTION_SEND)
      send.setType(file.type)
      send.putExtra(Intent.EXTRA_STREAM, uri)
      send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      const activity =
        Application.android.foregroundActivity ??
        Application.android.startActivity
      activity.startActivity(Intent.createChooser(send, null as never))
    },
  }
}
