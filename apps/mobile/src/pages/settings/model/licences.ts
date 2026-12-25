// The open-source parts the app ships, as the build lists them in
// licences.json (webpack.config.js).
import { knownFolders } from '@nativescript/core'

export interface LicencePart {
  name: string
  version: string
  licence: string
  /** further names a part is found by in search */
  keywords: string[]
}

let parts: Promise<LicencePart[]> | undefined

/** The parts, sorted by name; read once. */
export function loadLicences(): Promise<LicencePart[]> {
  parts ??= knownFolders
    .currentApp()
    .getFile('licences.json')
    .readText()
    .then((text) => JSON.parse(text) as LicencePart[])
  parts.catch(() => (parts = undefined))
  return parts
}
