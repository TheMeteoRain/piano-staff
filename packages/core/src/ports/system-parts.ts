/** An open-source project whose library a copy of the app carries, though it
 * is part of the operating system (scripts/appimage-licences.ts). */
export interface SystemPart {
  name: string
  /** '' when its source names none */
  version: string
  /** SPDX style: "LGPL-2.1-or-later" */
  licence: string
}
