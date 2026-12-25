import {
  caughtUp,
  NoMusicFound,
  type Account,
  type FinishedLine,
  type Maestro,
  type PhotoCheck,
  type PhotoReader,
  type PhotoReading,
  type ReadingProgress,
  type ReadLine,
} from '@piano-staff/core'

export interface HttpPhotoReaderOptions {
  /** the backend's origin */
  api: string
  account: Pick<Account, 'user' | 'accessToken'>
  /** leaves for the sign-in page, which comes back to this one */
  signIn: () => Promise<void>
  /** ms before each try after a dropped connection; as many tries as given */
  retries?: number[]
  /** ms of silence that mean the connection is gone; the backend sends an
   * empty line every 10 s */
  silence?: number
  /** where the id of the reading under way is kept, so it is found again
   * after the app was closed */
  kept?: Pick<Storage, 'getItem' | 'setItem'>
}

const KEPT_ID = 'reading-id'
/** ms after which a score that came is taken off the backend: by then it is
 * kept on the device, and if not, the backend has it for a day */
const TAKEN = 10_000

/** The backend runs one Maestro, the newest. */
const MAESTRO: Maestro = {
  number: 8,
  bestFor: 'Best all-round: clean scans and phone photos',
  isDefault: true,
}

/** One line of the answer to a reading (docs/backend.md, Maestro). */
type Report =
  | { progress: ReadingProgress }
  | { waiting: number }
  | { error: string }
  | { result: Omit<PhotoReading, 'lines'> & { lines: (Omit<ReadLine, 'crop'> & { crop: string })[] } }

/** The connection dropped, or the reader is busy: worth another try. */
class Dropped extends Error {}
/** The backend doesn't have this reading (any more). */
class NotThere extends Error {}

const SENT_AS_IS = ['image/jpeg', 'image/png', 'image/webp']
/** the backend takes 95 MB; the rest is the form around the photos */
const MAX_BYTES = 90e6
const MAX_WIDTH = 3000

async function asJpeg(photo: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(photo)
  const scale = Math.min(1, MAX_WIDTH / bitmap.width)
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale))
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 })
}
const sendable = async (photo: Blob) => (SENT_AS_IS.includes(photo.type) ? photo : asJpeg(photo))

function pause(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        reject(signal.reason as Error)
      },
      { once: true },
    )
  })
}

/** The answer's lines as they come; empty ones only show it is alive. */
async function* reports(body: ReadableStream<Uint8Array>, silence: number): AsyncGenerator<Report> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let rest = ''
  for (;;) {
    let timer: ReturnType<typeof setTimeout> | undefined
    const silent = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('silent')), silence)
    })
    const { done, value } = await Promise.race([reader.read(), silent])
      .catch(() => {
        void reader.cancel().catch(() => {})
        throw new Dropped('the connection dropped')
      })
      .finally(() => clearTimeout(timer))
    if (done) return
    const lines = (rest + decoder.decode(value, { stream: true })).split('\n')
    rest = lines.pop()!
    for (const line of lines) if (line) yield JSON.parse(line) as Report
  }
}

/** PhotoReader over the backend (apps/api), for signed-in people. A reading
 * goes on there whether or not the app is open; this follows it, and finds it
 * again after a drop or when it is picked up. The photos are sent again only
 * when the backend doesn't have it. */
export function httpPhotoReader({
  api,
  account,
  signIn,
  retries = [1000, 2000, 4000, 8000, 15_000],
  silence = 25_000,
  kept = localStorage,
}: HttpPhotoReaderOptions): PhotoReader {
  async function ask(method: string, path: string, body?: BodyInit, signal?: AbortSignal): Promise<Response> {
    const token = await account.accessToken().catch(() => {
      throw new Dropped('the sign-in server is out of reach')
    })
    if (!token) throw new Error('Not signed in')
    const response = await fetch(`${api}/v1/maestro/${path}`, {
      method,
      headers: { authorization: `Bearer ${token}` },
      body,
      signal,
    }).catch(() => {
      signal?.throwIfAborted()
      throw new Dropped('no connection')
    })
    if (response.status >= 500 || response.status === 429) throw new Dropped(`the backend answered ${response.status}`)
    if (response.status === 404) throw new NotThere()
    if (!response.ok) throw new Error(`The backend answered ${response.status}`)
    return response
  }

  /** what the backend saw in a photo it checked, sealed, by the photo as it
   * was given: sent along, its reading starts with the notes */
  const seen = new WeakMap<Blob, Promise<string[]>>()
  /** photos being read, which needn't be checked any more */
  const underWay = new WeakSet<Blob>()
  /** checks go two at a time: one is looked at while the next is on its way,
   * and the backend lets a person have only a few open */
  const lanes: Promise<unknown>[] = [Promise.resolve(), Promise.resolve()]
  let checks = 0

  async function checkNow(image: Blob): Promise<PhotoCheck> {
    if (underWay.has(image)) throw new Error('Its reading looks at it')
    const answer = sendable(image)
      .then((photo) => ask('POST', 'check', photo))
      .then((response) => response.json() as Promise<(PhotoCheck & { seen?: string[] }) | { error: string }>)
      .then((found) => {
        if ('error' in found) throw new Error(`The backend couldn't check it: ${found.error}`)
        return found
      })
    seen.set(image, answer.then((a) => a.seen ?? [], () => []))
    const { seen: _, ...check } = await answer
    return check
  }

  /** Follows a reading to its end. */
  async function follow(
    path: string,
    report: (progress: ReadingProgress | { ahead: number }) => void,
    signal?: AbortSignal,
  ): Promise<PhotoReading> {
    const { body } = await ask('GET', path, undefined, signal)
    for await (const got of reports(body!, silence)) {
      signal?.throwIfAborted()
      if ('progress' in got) report(got.progress)
      else if ('waiting' in got) report({ ahead: got.waiting })
      else if ('error' in got) {
        if (got.error === 'no_music') throw new NoMusicFound('No photo holds a whole line of music')
        throw new Error(`Maestro stopped: ${got.error}`)
      } else
        return {
          ...got.result,
          lines: got.result.lines.map((line) => ({
            ...line,
            crop: new Blob([Uint8Array.from(atob(line.crop), (c) => c.charCodeAt(0))], { type: 'image/webp' }),
          })),
        }
    }
    signal?.throwIfAborted()
    throw new Dropped('the answer ended early')
  }

  /** the photos of a reading that may still go on out of reach */
  let lost: Blob[] | undefined
  const forget = (id: string) => void ask('DELETE', `readings/${id}`).catch(() => {})

  async function readAll(
    given: Blob[],
    onProgress: (progress: ReadingProgress) => void,
    signal?: AbortSignal,
    before?: FinishedLine[],
  ): Promise<PhotoReading> {
    const known = kept.getItem(KEPT_ID)
    const again = lost?.length === given.length && lost.every((photo, i) => photo === given[i])
    const earlier = before || again ? known : null
    // this one takes its place: a device has one reading at a time
    if (known && !earlier) forget(known)
    lost = undefined
    const id = earlier || crypto.randomUUID()
    kept.setItem(KEPT_ID, id)
    const path = `readings/${id}`
    const stop = () => forget(id)
    signal?.addEventListener('abort', stop, { once: true })

    let form: Promise<FormData> | undefined
    async function photosForm(): Promise<FormData> {
      let photos = await Promise.all(given.map(sendable))
      // a check under way is worth waiting for: the reading would have to do the same first
      let checked = await Promise.all(given.map((photo) => seen.get(photo) ?? []))
      const size = photos.reduce((sum, p) => sum + p.size, 0)
      if (size + JSON.stringify(checked).length > MAX_BYTES) checked = []
      if (size > MAX_BYTES) photos = await Promise.all(photos.map(asJpeg))
      const form = new FormData()
      photos.forEach((photo, i) => form.append('photo', photo, `${i + 1}`))
      form.append('finished', JSON.stringify(finished))
      form.append('seen', JSON.stringify(checked))
      return form
    }

    let sent = !!earlier
    let sentAgain = false
    const finished = [...(before ?? [])]
    let last: ReadingProgress = { step: 'photos', share: 0, lines: 0 }
    for (let tried = 0; ; tried++) {
      try {
        if (!sent) await ask('PUT', path, await (form ??= photosForm()), signal)
        sent = true
        const reading = await follow(
          path,
          (progress) => {
            if ('ahead' in progress) return onProgress({ ...last, waiting: { ahead: progress.ahead } })
            // following again starts with the last report, which may be known
            const line = progress.finished?.line
            if (finished.some((l) => l.line === line)) delete progress.finished
            if (progress.finished) finished.push(progress.finished)
            // a reader that starts again finds its place before the view moves on
            if (!caughtUp(progress, last)) return
            tried = 0
            last = progress
            onProgress(progress)
          },
          signal,
        )
        signal?.removeEventListener('abort', stop)
        setTimeout(stop, TAKEN)
        return reading
      } catch (error) {
        signal?.throwIfAborted()
        if (error instanceof NotThere && sent && !sentAgain) {
          sent = false
          sentAgain = true
          continue
        }
        if (!(error instanceof Dropped)) {
          stop()
          throw error
        }
        delete last.finished
        // a drop that the first retry mends isn't worth a word
        if (!navigator.onLine || tried > 0) onProgress({ ...last, waiting: 'connection' })
        if (!navigator.onLine) {
          tried = 0
          while (!navigator.onLine) await pause(1000, signal)
        } else if (tried >= retries.length) {
          lost = given
          throw new Error('Maestro can’t be reached', { cause: error })
        } else await pause(retries[tried]!, signal)
      }
    }
  }

  return {
    maestros: [MAESTRO],
    signedIn: () => !!account.user(),
    signIn,
    check(image) {
      const lane = checks++ % lanes.length
      const check = lanes[lane]!.then(() => checkNow(image))
      lanes[lane] = check.catch(() => {})
      return check
    },

    read(_maestro, given, onProgress, signal, before) {
      for (const photo of given) underWay.add(photo)
      return readAll(given, onProgress, signal, before).finally(() => given.forEach((photo) => underWay.delete(photo)))
    },
  }
}
