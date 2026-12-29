import { afterEach, expect, it, vi } from 'vitest'
import { NoMusicFound, TooLarge, type AccountUser, type ReadingProgress } from '@piano-staff/core'
import { httpPhotoReader } from '../src/photo-reader'

afterEach(() => vi.unstubAllGlobals())

it('is made where the browser refuses localStorage', () => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new DOMException('Access is denied', 'SecurityError')
    },
  })
  try {
    expect(() => httpPhotoReader({ api: '', account: {} as never, signIn: async () => {} })).not.toThrow()
  } finally {
    Reflect.deleteProperty(globalThis, 'localStorage')
  }
})

const photo = new Blob(['photo'], { type: 'image/jpeg' })
const line = (n: number) => ({ line: n, tokens: [`sealed ${n}`], confidence: 0.9 })
const notes = (share: number, finished?: number): object => ({
  progress: { step: 'notes', share, lines: 2, ...(finished ? { finished: line(finished) } : {}) },
})
const result = {
  result: { musicxml: '<score/>', repeated: 0, lines: [{ photo: 1, line: 1, bars: [1, 2], crop: btoa('crop') }] },
}

/** An answer of these reports, cut in the middle of lines, ending or dropping. */
function answer(reports: object[], drops = false): Response {
  const text = `\n${reports.map((r) => `${JSON.stringify(r)}\n`).join('')}`
  const bytes = new TextEncoder().encode(text)
  let at = 0
  return new Response(
    new ReadableStream({
      pull(c) {
        if (at < bytes.length) c.enqueue(bytes.slice(at, (at += 40)))
        else if (drops) c.error(new TypeError('network'))
        else c.close()
      },
    }),
  )
}

/** A backend that answers GETs of a reading with these, in order; it takes
 * every PUT and DELETE. */
function reader(answers: (Response | Error)[], user: AccountUser | null = { id: 'ada', email: 'ada@example.org', name: 'Ada' }, id: string | null = null) {
  const asked: { what: string; auth: string; finished?: number[]; seen?: string }[] = []
  vi.stubGlobal('navigator', { onLine: true })
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const form = init.body instanceof FormData ? init.body : undefined
    asked.push({
      what: `${init.method} ${url}`,
      auth: (init.headers as Record<string, string>).authorization!,
      ...(form && {
        finished: (JSON.parse(form.get('finished') as string) as { line: number }[]).map((l) => l.line),
        seen: form.get('seen') as string,
      }),
    })
    if (init.method === 'PUT' || init.method === 'DELETE') return new Response(null, { status: 204 })
    const next = answers.shift()!
    if (next instanceof Error) throw next
    return next
  })
  const signIn = vi.fn(async () => {})
  const kept = { id, getItem: () => kept.id, setItem: (_: string, value: string) => void (kept.id = value) }
  const made = httpPhotoReader({
    api: '/api',
    account: { user: () => user, accessToken: async () => (user ? 'token' : null) },
    signIn,
    retries: [0, 0],
    silence: 50,
    kept,
  })
  const path = () => `/api/v1/maestro/readings/${kept.id}`
  return { reader: made, asked, whats: () => asked.map((a) => a.what.replace(path(), 'it')), signIn, kept }
}
const missing = () => new Response('{"error":"no_reading"}', { status: 404 })

it('sends the photos with the person’s token and follows, telling how many are ahead', async () => {
  const { reader: r, asked, whats } = reader([answer([{ waiting: 2 }, notes(0.5), result])])
  const seen: ReadingProgress[] = []
  const reading = await r.read(8, [photo], (p) => seen.push(p))
  expect(whats()).toEqual(['PUT it', 'GET it'])
  expect(asked[0]).toMatchObject({ auth: 'Bearer token', finished: [], seen: '[[]]' })
  expect(seen.map((p) => p.waiting ?? p.share)).toEqual([{ ahead: 2 }, 0.5])
  expect(await reading.lines[0]!.crop.text()).toBe('crop')
})

it('sends along what a check saw in the same photo', async () => {
  const check = new Response(JSON.stringify({ lines: [], warning: null, seen: ['sealed'] }))
  const { reader: r, asked } = reader([check, answer([result])])
  expect(await r.check(photo)).toEqual({ lines: [], warning: null })
  await r.read(8, [new Blob(['another'], { type: 'image/jpeg' }), photo], () => {})
  expect(asked[1]!.seen).toBe('[[],["sealed"]]')
})

it('fails a check the backend couldn’t do, though its answer had begun', async () => {
  const { reader: r } = reader([new Response('\n\n{"error":"failed"}')])
  await expect(r.check(photo)).rejects.toThrow('failed')
})

it('checks two photos at a time; a reading waits for those and drops the rest', async () => {
  const { reader: r } = reader([])
  const asked: string[] = []
  const answers: (() => void)[] = []
  vi.stubGlobal('fetch', (_: string, init: RequestInit) => {
    asked.push(init.body instanceof FormData ? `sent ${init.body.get('seen')}` : init.method!)
    if (init.method !== 'POST') return Promise.resolve(answer([result]))
    return new Promise((done) => answers.push(() => done(new Response(JSON.stringify({ lines: [], warning: null, seen: ['s'] })))))
  })
  const photos = ['1', '2', '3'].map((n) => new Blob([n], { type: 'image/jpeg' }))
  const checks = Promise.allSettled(photos.map((p) => r.check(p)))
  await vi.waitFor(() => expect(answers).toHaveLength(2))
  const reading = r.read(8, photos, () => {})
  await new Promise((done) => setTimeout(done))
  expect(asked).toEqual(['POST', 'POST'])
  answers.forEach((done) => done())
  await reading
  expect(asked).toEqual(['POST', 'POST', 'sent [["s"],["s"],[]]', 'GET'])
  expect((await checks).map((c) => c.status)).toEqual(['fulfilled', 'fulfilled', 'rejected'])
})

it('finds its reading again after a drop, and never goes backwards', async () => {
  const { reader: r, whats } = reader([
    answer([notes(0.4), notes(0.6, 1)], true),
    new TypeError('no connection'),
    // the reader itself began again meanwhile
    answer([notes(0.6, 1), notes(0.4), notes(0.8, 2), result]),
  ])
  const shares: number[] = []
  const lines: number[] = []
  await r.read(8, [photo], (p) => {
    if (!p.waiting) shares.push(p.share)
    if (p.finished) lines.push(p.finished.line)
  })
  expect(lines).toEqual([1, 2])
  expect(whats()).toEqual(['PUT it', 'GET it', 'GET it', 'GET it'])
  expect(shares).toEqual([0.4, 0.6, 0.6, 0.8])
})

it('picked up, it asks for its reading first and sends the photos only when it is gone', async () => {
  const there = reader([answer([notes(0.9), result])], undefined, 'earlier')
  await there.reader.read(8, [photo], () => {}, undefined, [])
  expect(there.whats()).toEqual(['GET it'])
  expect(there.kept.id).toBe('earlier')

  const gone = reader([missing(), answer([result])], undefined, 'earlier')
  await gone.reader.read(8, [photo], () => {}, undefined, [line(1)])
  expect(gone.whats()).toEqual(['GET it', 'PUT it', 'GET it'])
  expect(gone.asked[1]!.finished).toEqual([1])

  const never = reader([missing(), missing()], undefined, 'earlier')
  await expect(never.reader.read(8, [photo], () => {}, undefined, [])).rejects.toThrowErrorMatchingInlineSnapshot(`[Error: the backend answered 404]`)
})

it('takes its reading off the backend when it is stopped, replaced or taken', async () => {
  const { reader: r, asked, whats } = reader([answer([notes(0.4)], true), answer([result])], undefined, 'earlier')
  const stop = new AbortController()
  const stopped = r.read(8, [photo], () => stop.abort(), stop.signal)
  await expect(stopped).rejects.toThrowErrorMatchingInlineSnapshot(`[AbortError: This operation was aborted]`)
  expect(asked[0]!.what).toBe('DELETE /api/v1/maestro/readings/earlier')
  expect(whats().slice(1)).toEqual(['PUT it', 'GET it', 'DELETE it'])

  vi.useFakeTimers({ toFake: ['setTimeout'] })
  await r.read(8, [photo], () => {})
  expect(whats().at(-1)).toBe('GET it')
  await vi.advanceTimersByTimeAsync(10_000)
  vi.useRealTimers()
  expect(whats().at(-1)).toBe('DELETE it')
})

it('tried again after the backend was out of reach, it follows the same reading', async () => {
  const down = () => new Response('', { status: 503 })
  const { reader: r, whats } = reader([down(), down(), down(), answer([result])])
  await expect(r.read(8, [photo], () => {})).rejects.toThrow('can’t be reached')
  await r.read(8, [photo], () => {})
  expect(whats()).toEqual(['PUT it', 'GET it', 'GET it', 'GET it', 'GET it'])
})

it('takes silence for a drop', async () => {
  const silent = new Response(new ReadableStream({ start: (c) => c.enqueue(new TextEncoder().encode('\n')) }))
  const { reader: r, whats } = reader([silent, answer([result])])
  await r.read(8, [photo], () => {})
  expect(whats()).toEqual(['PUT it', 'GET it', 'GET it'])
})

it('waits while offline', async () => {
  const { reader: r } = reader([new TypeError('no connection'), answer([result])])
  vi.stubGlobal('navigator', { onLine: false })
  const seen: ReadingProgress[] = []
  await r.read(8, [photo], (p) => {
    seen.push(p)
    vi.stubGlobal('navigator', { onLine: true })
  })
  expect(seen.map((p) => p.waiting)).toEqual(['connection'])
})

it('says it waits once a retry has failed too', async () => {
  const down = () => new Response('', { status: 502 })
  const waits = async (...answers: Response[]) => {
    const seen: ReadingProgress[] = []
    await reader(answers).reader.read(8, [photo], (p) => seen.push(p))
    return seen.map((p) => p.waiting)
  }
  expect(await waits(down(), answer([result]))).toEqual([])
  expect(await waits(down(), down(), answer([result]))).toEqual(['connection'])
})

it('gives up when the backend stays out of reach, stops at once on other answers', async () => {
  const down = () => new Response('', { status: 503 })
  await expect(reader([down(), down(), down()]).reader.read(8, [photo], () => {})).rejects.toThrow('can’t be reached')
  await expect(reader([answer([{ error: 'no_music' }])]).reader.read(8, [photo], () => {})).rejects.toBeInstanceOf(NoMusicFound)
  const { reader: refused, whats } = reader([new Response('', { status: 401 })])
  await expect(refused.read(8, [photo], () => {})).rejects.toThrow('401')
  expect(whats()).toEqual(['PUT it', 'GET it', 'DELETE it'])
})

it('signed out, it sends nothing and offers the sign-in', async () => {
  const { reader: r, asked, signIn } = reader([], null)
  expect(r.signedIn()).toBe(false)
  await expect(r.read(8, [photo], () => {})).rejects.toThrow('Not signed in')
  expect(asked).toEqual([])
  await r.signIn()
  expect(signIn).toHaveBeenCalled()
})

it('sends nothing when the photos are too large together, even made smaller', async () => {
  const { reader: r, asked } = reader([])
  const large = Object.defineProperty(new Blob(['x'], { type: 'image/jpeg' }), 'size', { value: 50e6 })
  vi.stubGlobal('createImageBitmap', async () => ({ width: 10, height: 10, close() {} }))
  vi.stubGlobal('OffscreenCanvas', class {
    getContext = () => ({ drawImage() {}, fillRect() {} })
    convertToBlob = async () => large
  })
  await expect(r.read(8, [large, large], () => {})).rejects.toBeInstanceOf(TooLarge)
  expect(asked.filter((a) => a.what.startsWith('PUT'))).toEqual([])
})
