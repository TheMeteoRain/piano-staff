// A backend in memory for the account flow (apps/api's account, changes and
// files routes, with one person at a time and any password but "wrong").
// Google sends the browser straight back: with an account of its own, or, once
// /google?as=link was asked, with one that has its email.
// Run it beside the flow: `node e2e/backend.mjs`, with
// `adb reverse tcp:5691 tcp:5691`. GET /reset starts afresh; GET
// /other-device?name=X is another device adding a collection; GET /state says
// what is here.
import { createServer } from 'node:http'

const PORT = 5691
let people, records, files, seq, google
const live = new Set()
function reset() {
  people = new Map()
  records = new Map()
  files = new Map()
  seq = 0
  google = 'new'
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
  const hash = /^\/files\/(\w+)$/.exec(path)?.[1]
  if (hash && request.method === 'PUT')
    return (files.set(hash, body), say(200, {}))
  if (hash && files.has(hash)) {
    response.writeHead(200, { 'content-type': 'application/octet-stream' })
    return response.end(request.method === 'HEAD' ? undefined : files.get(hash))
  }
  say(404, { error: 'not_found' })
}).listen(PORT, () => console.log(`test backend on ${PORT}`))
