// The open-source parts the app is built with (Settings › About ›
// Open-source licences). The build writes them to licences.json
// (apps/web/build/licences.ts), which the service worker precaches, so the
// page works offline.

/** One row of the list: a package, or a part that is not a package (a
 * font, samples, a model). */
export interface LicencePart {
  name: string
  /** the package's version; a part's when its source names one, else '' */
  version: string
  /** SPDX style: "MIT", "Apache-2.0", "OFL-1.1" */
  licence: string
  /** the full licence text, which ships with the app; the page doesn't show it */
  text: string
  /** further names a part is found by in search */
  keywords: string[]
}

let parts: Promise<LicencePart[]> | undefined

/** The parts, sorted by name; loaded once. */
export function loadLicences(): Promise<LicencePart[]> {
  parts ??= fetch('/licences.json').then((res) => {
    if (!res.ok) throw new Error(`licences.json: ${res.status}`)
    return res.json() as Promise<LicencePart[]>
  })
  parts.catch(() => (parts = undefined))
  return parts
}
