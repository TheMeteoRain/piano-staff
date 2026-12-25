// Checks a running Kratos that keeps its data in Turso: one person's whole
// way through, then many at once, where the turns in turso.go matter.
//   node docker/kratos/try.mjs [http://127.0.0.1:4433]
// Development only: the people it makes (try-…@example.com) stay.
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'

const KRATOS = process.argv[2] ?? 'http://127.0.0.1:4433'
const password = randomBytes(12).toString('base64url')
const email = () => `try-${randomBytes(4).toString('hex')}@example.com`

async function call(path, { body, method, session } = {}) {
  const response = await fetch(KRATOS + path, {
    method: method ?? (body ? 'POST' : 'GET'),
    headers: {
      'content-type': 'application/json',
      accept: 'application/json',
      ...(session && { 'x-session-token': session }),
    },
    body: body && JSON.stringify(body),
  })
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : {} }
}
async function send(form, body) {
  const flow = await call(`/self-service/${form}/api`)
  return call(`/self-service/${form}?flow=${flow.body.id}`, { body })
}
const register = (email) =>
  send('registration', {
    method: 'password',
    password,
    traits: { email, name: 'Try' },
  })
const signIn = (identifier, word = password) =>
  send('login', { method: 'password', identifier, password: word })
const who = (session) => call('/sessions/whoami', { session })
/** the numbers of what Kratos says is wrong */
const told = ({ body }) =>
  [...(body.ui?.nodes ?? []), body.ui ?? {}]
    .flatMap((part) => part.messages ?? [])
    .map((message) => message.id)

async function timed(what, run) {
  const start = performance.now()
  const result = await run()
  console.log(`${what}: ${Math.round(performance.now() - start)} ms`)
  return result
}

const ada = email()
const made = await timed('register', () => register(ada))
assert.equal(made.status, 200)
assert.ok(made.body.session_token)
assert.deepEqual(told(await register(ada)), [4000007], 'email taken')
assert.deepEqual(told(await signIn(ada, 'not-the-word')), [4000006])
const entered = await timed('sign in', () => signIn(ada))
const session = entered.body.session_token
const kept = await timed('stay signed in', () => who(session))
assert.equal(kept.body.identity.traits.email, ada)

await timed('10 register and sign in at once', () =>
  Promise.all(
    Array.from({ length: 10 }, async () => {
      const one = email()
      assert.equal((await register(one)).status, 200)
      const { body } = await signIn(one)
      assert.equal((await who(body.session_token)).status, 200)
    }),
  ),
)
const twice = email()
const same = await Promise.all([1, 2, 3].map(() => register(twice)))
assert.deepEqual(same.map((r) => r.status).toSorted(), [200, 400, 400])

const out = await call('/self-service/logout/api', {
  method: 'DELETE',
  body: { session_token: session },
})
assert.equal(out.status, 204)
assert.equal((await who(session)).status, 401)
console.log('all right')
