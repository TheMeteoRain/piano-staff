import {
  caughtUp,
  NoMusicFound,
  TooLarge,
  type Account,
  type FinishedLine,
  type Maestro,
  type PhotoCheck,
  type PhotoReader,
  type PhotoReading,
  type ReadingProgress,
  type ReadLine,
} from '@piano-staff/core'
import { Dropped, linesOf } from './lines'

/** The form a reading starts with. */
export interface ReadingForm {
  photos: Blob[]
  /** JSON fields */
  finished: string
  seen: string
}

/** How requests travel and pictures are made on this platform. Both requests
 * reject when the connection fails or `signal` aborts. */
export interface ReaderWire {
  /** Resolves with the whole answer. */
  send(
    method: string,
    url: string,
    token: string,
    body?: Blob | ReadingForm,
    signal?: AbortSignal,
  ): Promise<{ status: number; text: string }>
  /** Hands over the answer's lines as they come, without the empty ones, and
   * resolves with its status once it ends; rejects after `silence` ms
   * without a word. */
  follow(
    url: string,
    token: string,
    silence: number,
    line: (line: string) => void,
    signal?: AbortSignal,
  ): Promise<number>
  /** the picture as a JPEG, at most this wide */
  jpeg(picture: Blob, maxWidth: number): Promise<Blob>
  online(): boolean
}

export interface PhotoReaderOptions {
  /** the backend's origin */
  readonly api: string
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
  kept: Pick<Storage, 'getItem' | 'setItem'>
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

/** The backend doesn't have this reading (any more). */
class NotThere extends Error {}

const SENT_AS_IS = ['image/jpeg', 'image/png', 'image/webp']
/** the backend takes 95 MB; the rest is the form around the photos */
const MAX_BYTES = 90e6
const MAX_WIDTH = 3000

function abortError(): Error {
  return Object.assign(new Error('The reading was stopped'), { name: 'AbortError' })
}
// NativeScript's AbortSignal has neither a reason nor throwIfAborted
function checkStopped(signal?: AbortSignal) {
  if (signal?.aborted) throw (signal.reason as Error | undefined) ?? abortError()
}

function pause(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(timer)
      reject((signal.reason as Error | undefined) ?? abortError())
    })
  })
}

/** PhotoReader over the backend (apps/api), for signed-in people. A reading
 * goes on there whether or not the app is open; this follows it, and finds it
 * again after a drop or when it is picked up. The photos are sent again only
 * when the backend doesn't have it. */
export function photoReaderOver(wire: ReaderWire, options: PhotoReaderOptions): PhotoReader {
  const { account, signIn, retries = [1000, 2000, 4000, 8000, 15_000], silence = 25_000, kept } = options
  const asJpeg = (photo: Blob) => wire.jpeg(photo, MAX_WIDTH)
  const sendable = async (photo: Blob) => (SENT_AS_IS.includes(photo.type) ? photo : asJpeg(photo))

  /** Makes a request with a fresh token; what the answer's status means. */
  async function over<T extends { status: number }>(
    make: (token: string) => Promise<T>,
    signal?: AbortSignal,
  ): Promise<T> {
    const token = await account.accessToken().catch(() => {
      throw new Dropped('the sign-in server is out of reach')
    })
    if (!token) throw new Error('Not signed in')
    checkStopped(signal)
    const answer = await make(token).catch(() => {
      checkStopped(signal)
      throw new Dropped('no connection')
    })
    const { status } = answer
    if (status >= 500 || status === 429) throw new Dropped(`the backend answered ${status}`)
    if (status === 404) throw new NotThere('the backend answered 404')
    if (status >= 400) throw new Error(`The backend answered ${status}`)
    return answer
  }
  const at = (path: string) => `${options.api}/v1/maestro/${path}`
  const ask = async (method: string, path: string, body?: Blob | ReadingForm, signal?: AbortSignal) =>
    (await over((token) => wire.send(method, at(path), token, body, signal), signal)).text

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
      .then((text) => JSON.parse(text) as (PhotoCheck & { seen?: string[] }) | { error: string })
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
    let end: PhotoReading | Error | undefined
    await over(async (token) => {
      const status = await wire.follow(
        at(path),
        token,
        silence,
        (line) => {
          if (end || signal?.aborted) return
          const got = JSON.parse(line) as Report
          if ('progress' in got) report(got.progress)
          else if ('waiting' in got) report({ ahead: got.waiting })
          else if ('error' in got)
            end =
              got.error === 'no_music'
                ? new NoMusicFound('No photo holds a whole line of music')
                : new Error(`Maestro stopped: ${got.error}`)
          else
            end = {
              ...got.result,
              lines: got.result.lines.map((line) => ({
                ...line,
                crop: new Blob([Uint8Array.from(atob(line.crop), (c) => c.charCodeAt(0))], { type: 'image/webp' }),
              })),
            }
        },
        signal,
      ).catch((error: unknown) => {
        // it has said all it had to
        if (end) return 200
        throw error
      })
      return { status }
    }, signal)
    checkStopped(signal)
    if (end instanceof Error) throw end
    if (end) return end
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
    signal?.addEventListener('abort', stop)

    let form: Promise<ReadingForm> | undefined
    async function photosForm(): Promise<ReadingForm> {
      let photos = await Promise.all(given.map(sendable))
      // a check under way is worth waiting for: the reading would have to do the same first
      let checked = await Promise.all(given.map((photo) => seen.get(photo) ?? []))
      const size = photos.reduce((sum, p) => sum + p.size, 0)
      if (size + JSON.stringify(checked).length > MAX_BYTES) checked = []
      if (size > MAX_BYTES) {
        photos = await Promise.all(photos.map(asJpeg))
        if (photos.reduce((sum, p) => sum + p.size, 0) > MAX_BYTES) throw new TooLarge()
      }
      return { photos, finished: JSON.stringify(finished), seen: JSON.stringify(checked) }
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
        checkStopped(signal)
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
        if (!wire.online() || tried > 0) onProgress({ ...last, waiting: 'connection' })
        if (!wire.online()) {
          tried = 0
          while (!wire.online()) await pause(1000, signal)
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

const browserWire: ReaderWire = {
  async send(method, url, token, body, signal) {
    let sent: BodyInit | undefined
    if (body && 'photos' in body) {
      sent = new FormData()
      for (const [i, photo] of body.photos.entries()) sent.append('photo', photo, `${i + 1}`)
      sent.append('finished', body.finished)
      sent.append('seen', body.seen)
    } else sent = body
    const request: RequestInit = { method, headers: { authorization: `Bearer ${token}` }, body: sent, signal }
    const answer = await fetch(url, request)
    return { status: answer.status, text: await answer.text() }
  },
  async follow(url, token, silence, line, signal) {
    const answer = await fetch(url, { method: 'GET', headers: { authorization: `Bearer ${token}` }, signal })
    if (answer.ok) for await (const text of linesOf(answer.body!, silence)) line(text)
    return answer.status
  },
  async jpeg(picture, maxWidth) {
    const bitmap = await createImageBitmap(picture)
    const scale = Math.min(1, maxWidth / bitmap.width)
    const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale))
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 })
  },
  online: () => navigator.onLine,
}

/** localStorage, asked for only when it is used: a browser that refuses it
 * throws at its name, and a reading then lasts for this visit. */
const refusable: PhotoReaderOptions['kept'] = {
  getItem(key) {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  setItem(key, value) {
    try {
      localStorage.setItem(key, value)
    } catch {
      // not found again after a reload
    }
  },
}

/** The same in a browser. */
export const httpPhotoReader = (options: Omit<PhotoReaderOptions, 'kept'> & Partial<PhotoReaderOptions>): PhotoReader =>
  photoReaderOver(browserWire, { ...options, kept: options.kept ?? refusable })
