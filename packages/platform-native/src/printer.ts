/// <reference types="@nativescript/types-android" />
import { Application } from '@nativescript/core'

declare const fi: {
  akash: {
    piano: {
      mobile: {
        Printer: {
          print(activity: android.app.Activity, name: string, html: string): void
        }
      }
    }
  }
}

/** Prints with Android's print dialog. */
export interface Printer {
  /** Prints a picture (an image source) alone, as wide as the page, at the
   * top of an A4 page. `name` is the print job's. */
  print(name: string, picture: string): void
}

export const androidPrinter = (): Printer => ({
  print: (name, picture) =>
    fi.akash.piano.mobile.Printer.print(
      Application.android.foregroundActivity ??
        Application.android.startActivity,
      name,
      `<body style="margin:0"><img src="${picture}" style="display:block;width:100%"></body>`,
    ),
})
