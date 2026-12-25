import { sampleRequest } from '@piano-staff/engine/player'
import { allFiles } from '@piano-staff/engine/samples'

type Connection = { saveData?: boolean; effectiveType?: string }

/**
 * Caches every piano sample in the background once the first screen is
 * done, so every layer plays offline later. Files go through the engine's
 * sample queue behind whatever a screen needs, and a later visit carries on
 * with what is still missing. Nothing is decoded. Skipped under Data Saver
 * and on a 2G connection.
 */
export function warmPiano(
  folder: string,
  after = (start: () => void) => {
    // the page's load event comes before the first screen's score and
    // notation are in, so a few seconds more, then an idle moment
    const idle = () =>
      setTimeout(() => {
        if (typeof requestIdleCallback === 'function')
          requestIdleCallback(start, { timeout: 5000 })
        else start()
      }, 3000)
    if (document.readyState === 'complete') idle()
    else addEventListener('load', idle, { once: true })
  },
): Promise<void> {
  const connection = (navigator as { connection?: Connection }).connection
  if (
    connection?.saveData ||
    ['slow-2g', '2g'].includes(connection?.effectiveType ?? '') ||
    typeof caches === 'undefined'
  )
    return Promise.resolve()
  return new Promise<void>((done) => after(() => done())).then(async () => {
    void navigator.storage?.persist?.()
    // the service worker's runtime cache for samples (service-worker.ts);
    // written here too, as the worker may not control the page yet
    const cache = await caches.open('piano-samples')
    // the precache keeps its files under a revision query
    const cached = (url: string) => caches.match(url, { ignoreSearch: true })
    await Promise.all(
      allFiles().map(async (file) => {
        const url = `${folder}/${encodeURIComponent(file)}`
        if (await cached(url)) return
        await sampleRequest(
          url,
          async () => {
            // the player may have fetched it meanwhile
            if (await cached(url)) return
            const response = await fetch(url, { priority: 'low' })
            if (response.ok) await cache.put(url, response)
          },
          false,
        ).catch(() => {
          // offline or gone: the next visit tries again
        })
      }),
    )
  })
}
