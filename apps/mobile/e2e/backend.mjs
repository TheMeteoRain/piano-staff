// A backend in memory for the account and photo flows (apps/api's account,
// changes, files and maestro routes, with one person at a time and any
// password but "wrong"). Every photo has two lines, and every reading becomes
// the same six measures, in about SLOW ms.
// Google sends the browser straight back: with an account of its own, or, once
// /google?as=link was asked, with one that has its email.
// Run it beside the flow: `node e2e/backend.mjs`, with
// `adb reverse tcp:5691 tcp:5691`. GET /reset starts afresh; GET
// /other-device?name=X is another device adding a collection; GET /state says
// what is here.
import { createServer } from 'node:http'

const PORT = 5691
const SLOW = 6000
let people, records, files, seq, google, readings
const live = new Set()
/** a white WebP picture of one pixel */
const PIXEL = 'UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'
const SIX_MEASURES = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${[
  1, 2, 3, 4, 5, 6,
]
  .map(
    (n) =>
      `<measure number="${n}">${
        n > 1
          ? ''
          : '<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
      }${['C', 'D', 'E', 'F']
        .map(
          (step) =>
            `<note><pitch><step>${step}</step><octave>5</octave></pitch><duration>1</duration><type>quarter</type></note>`,
        )
        .join('')}</measure>`,
  )
  .join('')}</part></score-partwise>`
function reset() {
  people = new Map()
  records = new Map()
  files = new Map()
  seq = 0
  google = 'new'
  readings = new Map()
}
reset()

function store(record) {
  records.set(`${record.kind}/${record.id}`, { record, seq: ++seq })
  for (const response of live) response.write('data: changed\n\n')
}
const read = async (request) => {
  const parts = []
  for await (const part of request) parts.push(part)
  return Buffer.concat(parts)
}

createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost')
  const path = url.pathname.replace(/^\/api\/v1/, '')
  const say = (status, body, headers = {}) => {
    response.writeHead(status, { 'content-type': 'application/json', ...headers })
    response.end(body === undefined ? undefined : JSON.stringify(body))
  }
  const body = await read(request)
  const session = /session=([^;]+)/.exec(request.headers.cookie ?? '')?.[1]
  const cookie = (value) => ({
    'set-cookie': `session=${value}; Path=/api; HttpOnly; Secure; SameSite=Strict`,
  })
  const enter = (person) =>
    say(
      200,
      { ...person, token: `token-${person.id}`, expiresIn: 600 },
      cookie(person.email),
    )
  const route = `${request.method} ${path}`
  console.log(route)

  if (path === '/reset') return (reset(), say(200, {}))
  if (path === '/google')
    return ((google = url.searchParams.get('as')), say(200, {}))
  if (path === '/state')
    return say(200, {
      records: [...records.values()].map((r) => r.record),
      files: [...files.keys()],
      people: people.size,
      live: live.size,
      readings: [...readings.values()],
    })
  if (path === '/other-device') {
    const at = new Date().toISOString()
    const id = crypto.randomUUID()
    store({
      kind: 'collection',
      id,
      updatedAt: at,
      body: {
        id,
        name: url.searchParams.get('name'),
        pieceIds: [],
        starredAt: null,
        createdAt: at,
        updatedAt: at,
      },
    })
    return say(200, {})
  }

  if (route === 'GET /account/options')
    return say(200, { vendors: ['google'], forgot: true })
  if (route === 'POST /account/register' || route === 'POST /account/sign-in') {
    const { email, password, name } = JSON.parse(body)
    if (password === 'wrong') return say(401, { error: 'wrong_password', left: 4 })
    if (path.endsWith('register') && people.has(email))
      return say(409, { error: 'email_taken' })
    const person = people.get(email) ?? {
      id: `person-${people.size + 1}`,
      email,
      name: name ?? 'Ada',
    }
    people.set(email, person)
    return enter(person)
  }
  if (route === 'POST /account/app/with/google')
    return say(200, { flow: 'f1', secret: 's1' })
  if (route === 'GET /account/with/google') {
    const query = google === 'link' ? 'sign-in=link-google&flow=f2' : 'code=c1'
    response.writeHead(303, { location: `musicalsight://account?${query}` })
    return response.end()
  }
  if (route === 'POST /account/app/arrive') {
    const { secret, code } = JSON.parse(body)
    if (secret !== 's1' || code !== 'c1')
      return say(401, { error: 'not_signed_in' })
    const person = { id: 'person-g', email: 'bo@example.com', name: 'Bo' }
    people.set(person.email, person)
    return enter(person)
  }
  if (route === 'GET /account/link')
    return /link=f2/.test(request.headers.cookie ?? '')
      ? say(200, { email: 'bo@example.com' })
      : say(404, { error: 'nothing_to_link' })
  if (route === 'POST /account/sign-out') return say(200, {}, cookie(''))
  const person = people.get(session)
  if (route === 'POST /account/token')
    return person ? enter(person) : say(401, { error: 'not_signed_in' })
  if (route === 'DELETE /account') {
    if (!person) return say(401, { error: 'not_signed_in' })
    reset()
    return say(200, {}, cookie(''))
  }

  if (!request.headers.authorization?.startsWith('Bearer token-'))
    return say(401, { error: 'not_signed_in' })
  if (route === 'GET /changes') {
    const newer = [...records.values()]
      .filter((r) => r.seq > Number(url.searchParams.get('since')))
      .sort((a, b) => a.seq - b.seq)
    return say(200, { records: newer.map((r) => r.record), seq, more: false })
  }
  if (route === 'POST /changes') {
    const refused = []
    for (const record of JSON.parse(body)) {
      const stored = records.get(`${record.kind}/${record.id}`)?.record
      if (!stored || record.updatedAt > stored.updatedAt) store(record)
      else if (record.updatedAt < stored.updatedAt) refused.push(stored)
    }
    return say(200, refused)
  }
  if (route === 'GET /changes/live') {
    response.writeHead(200, { 'content-type': 'text/event-stream' })
    response.write(':\n\n')
    live.add(response)
    const beat = setInterval(() => response.write(':\n\n'), 10_000)
    return response.on('close', () => {
      clearInterval(beat)
      live.delete(response)
    })
  }
  if (route === 'POST /maestro/check') {
    response.writeHead(200, { 'content-type': 'application/json' })
    response.write('\n')
    const line = (top) => ({
      corners: [
        [100, top],
        [1900, top],
        [1900, top + 300],
        [100, top + 300],
      ],
    })
    return response.end(
      JSON.stringify({
        lines: [line(200), line(700)],
        warning: null,
        seen: ['s1', 's2'],
      }),
    )
  }
  const reading = /^\/maestro\/readings\/([\w-]+)$/.exec(path)?.[1]
  if (reading && request.method === 'PUT') {
    const form = await new Response(body, {
      headers: { 'content-type': request.headers['content-type'] },
    }).formData()
    readings.set(reading, {
      photos: form.getAll('photo').map((photo) => `${photo.type} ${photo.size}`),
      seen: form.get('seen'),
      started: Date.now(),
    })
    return say(204)
  }
  if (reading && request.method === 'DELETE')
    return (readings.delete(reading), say(204))
  if (reading && request.method === 'GET') {
    const it = readings.get(reading)
    if (!it) return say(404, { error: 'no_reading' })
    response.writeHead(200, { 'content-type': 'application/x-ndjson' })
    const tell = (report) => response.write(`${JSON.stringify(report)}\n`)
    const total = it.photos.length * 2
    const seen = (done) =>
      it.photos.map((_, p) => ({
        pages: 1,
        lines: [0, 1].map((l) => {
          const n = p * 2 + l
          return n < done ? { measures: 3, done: true } : { measures: 0 }
        }),
      }))
    const progress = (step, share, more) =>
      tell({ progress: { step, share, lines: total, ...more } })
    progress('photos', 0, { photo: 1 })
    progress('lines', 0.1, { photo: 1, seen: seen(0) })
    let done = 0
    const beat = setInterval(() => {
      if (Date.now() - it.started < ((done + 1) * SLOW) / (total + 1)) return
      if (done < total) {
        done++
        return progress('notes', 0.2 + (0.7 * done) / total, {
          seen: seen(done),
          line: Math.min(done + 1, total),
          finished: { line: done, tokens: ['sealed'], confidence: 0.9 },
          details: {
            title: { state: 'read', value: 'Read from a photo', photo: 1 },
          },
        })
      }
      clearInterval(beat)
      progress('ready', 1, { seen: seen(total) })
      tell({
        result: {
          musicxml: SIX_MEASURES,
          repeated: 0,
          lines: [
            { photo: 1, line: 1, bars: [1, 3], crop: PIXEL, confidence: 0.9 },
            { photo: 1, line: 2, bars: [4, 6], crop: PIXEL, confidence: 0.9 },
          ],
        },
      })
      response.end()
    }, 200)
    return response.on('close', () => clearInterval(beat))
  }
  const hash = /^\/files\/(\w+)$/.exec(path)?.[1]
  if (hash && request.method === 'PUT')
    return (files.set(hash, body), say(200, {}))
  if (hash && files.has(hash)) {
    response.writeHead(200, { 'content-type': 'application/octet-stream' })
    return response.end(request.method === 'HEAD' ? undefined : files.get(hash))
  }
  say(404, { error: 'not_found' })
}).listen(PORT, () => console.log(`test backend on ${PORT}`))
