// For development: plays Google (an OpenID Connect provider that believes
// whatever is typed) and catches the mails, shown at /mail.
import { createHash, createSign, generateKeyPairSync, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'

const ISSUER = 'http://stand-ins:9911' // what Kratos calls it
const SEEN = 'http://localhost:9911' // what the browser calls it
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const people = new Map()
const mails = []
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
const html = (text) =>
  String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)

function idToken({ email, name, nonce, client }) {
  const now = Math.floor(Date.now() / 1000)
  const sub = createHash('sha256').update(email).digest('hex')
  const claims = { iss: ISSUER, aud: client, sub, iat: now, exp: now + 600, nonce, email, email_verified: true, name }
  const body = `${b64({ alg: 'RS256', kid: 'k', typ: 'JWT' })}.${b64(claims)}`
  return `${body}.${createSign('RSA-SHA256').update(body).sign(privateKey, 'base64url')}`
}

createServer(async (request, response) => {
  const url = new URL(request.url, SEEN)
  let body = ''
  for await (const part of request) body += part
  const send = (type, text) => response.writeHead(200, { 'content-type': type }).end(text)
  const json = (value) => send('application/json', JSON.stringify(value))
  const page = (text) =>
    send('text/html; charset=utf-8', `<meta name="viewport" content="width=device-width"><body style="font:16px system-ui;margin:3rem auto;max-width:22rem">${text}`)
  const q = url.searchParams
  switch (url.pathname) {
    case '/.well-known/openid-configuration':
      return json({ issuer: ISSUER, authorization_endpoint: `${SEEN}/auth`, token_endpoint: `${ISSUER}/token`, jwks_uri: `${ISSUER}/keys`, id_token_signing_alg_values_supported: ['RS256'], response_types_supported: ['code'], subject_types_supported: ['public'] })
    case '/keys':
      return json({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k', use: 'sig', alg: 'RS256' }] })
    case '/auth': {
      const hidden = ['redirect_uri', 'state', 'nonce', 'client_id'].map((k) => `<input type="hidden" name="${k}" value="${html(q.get(k) ?? '')}">`).join('')
      return page(`<h1>Stand-in for Google</h1><form action="/enter">${hidden}<p><label>Email<br><input name="email" type="email" required></label><p><label>Name<br><input name="name"></label><p><button>Continue</button> <button name="cancel" value="1" formnovalidate>Cancel</button></form>`)
    }
    case '/enter': {
      const to = new URL(q.get('redirect_uri'))
      to.searchParams.set('state', q.get('state'))
      if (q.get('cancel')) to.searchParams.set('error', 'access_denied')
      else {
        const code = randomUUID()
        people.set(code, { email: q.get('email'), name: q.get('name'), nonce: q.get('nonce') || undefined, client: q.get('client_id') })
        to.searchParams.set('code', code)
      }
      return response.writeHead(303, { location: to.href }).end()
    }
    case '/token': {
      const person = people.get(new URLSearchParams(body).get('code'))
      if (!person) return response.writeHead(400).end('{"error":"invalid_grant"}')
      return json({ access_token: 'a', token_type: 'Bearer', expires_in: 600, id_token: idToken(person) })
    }
    case '/mail':
      if (request.method === 'POST') {
        mails.unshift(JSON.parse(body))
        console.log(body)
        return json({ success: true })
      }
      if (q.has('json')) return json(mails)
      return page(`<h1>Mails</h1>${mails.map((m) => `<p>${html(m.email)}: <b>${html(m.dataVariables?.code)}</b>`).join('') || '<p>None yet.'}`)
    default:
      return response.writeHead(404).end()
  }
}).listen(9911)
