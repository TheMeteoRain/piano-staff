/// <reference types="@nativescript/types-android" />
import { getFileAccess, knownFolders, path } from '@nativescript/core'
import { storageGate } from './device-data'
import type { FileVault } from './score-store'

/** In front of every store's database and files on this device. */
export const gate = storageGate()

/** Score files in the app's documents folder, one file per hash. */
export const documentsVault = (folderName = 'scores'): FileVault =>
  gate.guard(folderVault(folderName))

/** Files the system may clear when it needs the room. */
export const cacheVault = (folderName: string): FileVault =>
  gate.guard(folderVault(folderName, knownFolders.temp()))

/** The same files, also reached while the gate is shut. */
export function folderVault(
  folderName: string,
  parent = knownFolders.documents(),
): FileVault {
  const folder = parent.getFolder(folderName).path
  const fileOf = (hash: string) => path.join(folder, hash)
  const fs = getFileAccess()
  return {
    async write(hash, data) {
      // written under a temporary name and renamed, so a crash mid-write
      // never leaves a partial file under the hash
      const partial = `${fileOf(hash)}.part`
      if (__ANDROID__) {
        // shortcut: NativeScript 9.1's writeBuffer* on Android 10+ hands the
        // buffer to the byte[] writer and aborts the app; write it with
        // java.io until core fixes that. The runtime passes an ArrayBuffer as
        // a ByteBuffer; the copy drops any native buffer (one read from a
        // file sits at its end) so all of it is written.
        const out = new java.io.FileOutputStream(partial)
        try {
          out.getChannel().write(data.slice(0) as never)
        } finally {
          out.close()
        }
      } else {
        await fs.writeBufferAsync(partial, data)
      }
      let error: unknown
      fs.rename(partial, fileOf(hash), (e) => (error = e))
      if (error) throw error
    },
    async read(hash) {
      return fs.fileExists(fileOf(hash))
        ? fs.readBufferAsync(fileOf(hash))
        : undefined
    },
    async exists(hash) {
      return fs.fileExists(fileOf(hash))
    },
    async remove(hash) {
      let error: unknown
      if (fs.fileExists(fileOf(hash)))
        fs.deleteFile(fileOf(hash), (e) => (error = e))
      if (error) throw error
    },
    async clear() {
      await parent.getFolder(folderName).clear()
    },
  }
}
