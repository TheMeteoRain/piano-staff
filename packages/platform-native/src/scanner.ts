/// <reference types="@nativescript/types-android" />

interface ScannerListener {
  onReady(start: android.content.IntentSender): void
  onNone(error: string): void
}
declare const fi: {
  akash: {
    piano: {
      mobile: {
        Scanner: {
          prepare(
            activity: android.app.Activity,
            pages: number,
            listener: ScannerListener,
          ): void
          pages(
            intent: android.content.Intent | null,
          ): ArrayLike<string>
          Listener: new (listener: ScannerListener) => ScannerListener
        }
      }
    }
  }
}

/** What starts Google's document scanner; rejects where there is none. */
export function scanner(
  activity: android.app.Activity,
  pages = 0,
): Promise<android.content.IntentSender> {
  return new Promise((resolve, reject) => {
    const { Scanner } = fi.akash.piano.mobile
    Scanner.prepare(
      activity,
      pages,
      new Scanner.Listener({
        onReady: resolve,
        onNone: (error) => reject(new Error(error)),
      }),
    )
  })
}

/** The addresses of the pages scanned, in order. */
export function scanned(intent: android.content.Intent | null): string[] {
  const pages = fi.akash.piano.mobile.Scanner.pages(intent)
  // a Java array: it has a length and indexes, and is not iterable
  return Array.from({ length: pages.length }, (_, i) => pages[i]!)
}
