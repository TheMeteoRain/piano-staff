// Plays the test keyboard of a debug build (a virtual MIDI device, App_Resources'
// TestKeyboard) for the Maestro flows, which cannot call adb themselves. Run it
// beside them: `node e2e/keyboard.mjs`; ADB and ANDROID_SERIAL pick another adb
// or device. GET /plug, /unplug, /play?keys=C4,E4 (down together, then up),
// /down?keys=C4 and /up?keys=C4.
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'

const PORT = 5690
const APP = 'fi.akash.piano.mobile'
const adb = (...args) =>
  execFileSync(process.env.ADB ?? 'adb', [
    ...(process.env.ANDROID_SERIAL ? ['-s', process.env.ANDROID_SERIAL] : []),
    ...args,
  ])
const send = (...extra) =>
  adb('shell', 'am', 'broadcast', '-n', `'${APP}/${APP}.TestKeyboard$Keys'`, ...extra)

const STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
/** "C♯5, A♭5" or a wait pill's "Play C♯5 and A♭5 together" → [73, 80] */
const pitches = (text) =>
  [...text.matchAll(/([A-G])([#♯b♭]?)(-?\d)/g)].map(
    ([, step, accidental, octave]) =>
      (Number(octave) + 1) * 12 +
      STEPS[step] +
      (!accidental ? 0 : '#♯'.includes(accidental) ? 1 : -1),
  )
const message = (status, keys, velocity) =>
  send(
    '--es',
    'bytes',
    keys
      .flatMap((key) => [status, key, velocity])
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join(''),
  )

const actions = {
  '/plug': () => send('--ez', 'plug', 'true'),
  '/unplug': () => send('--ez', 'plug', 'false'),
  '/down': (keys) => message(0x90, keys, 80),
  '/up': (keys) => message(0x80, keys, 0),
  '/play': (keys) => {
    message(0x90, keys, 80)
    message(0x80, keys, 0)
  },
}

createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost')
  const action = actions[url.pathname]
  try {
    action?.(pitches(url.searchParams.get('keys') ?? ''))
    response.writeHead(action ? 200 : 404).end()
  } catch (error) {
    response.writeHead(500).end(String(error))
  }
}).listen(PORT, '127.0.0.1', () => console.log(`test keyboard on ${PORT}`))
