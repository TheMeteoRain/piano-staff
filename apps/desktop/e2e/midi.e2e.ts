// MIDI in the desktop app. The machine running the tests may have no MIDI
// port, so the tests send the events the Rust bridge sends (`midi-devices`,
// `midi-message`, the shape `src-tauri/src/midi.rs` emits) through Tauri's
// event system; everything from the adapter on is the real app.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { imported, title, useApp } from './app.ts'

const app = useApp()

const emit = (event: string, payload: unknown) =>
  app.browser.execute(
    (event, payload) =>
      (
        window as unknown as {
          __TAURI__: {
            event: { emit(e: string, p: unknown): Promise<void> }
          }
        }
      ).__TAURI__.event.emit(event, payload),
    event,
    payload,
  )
const plug = () => emit('midi-devices', ['Test Keyboard'])
const press = (pitch: number) =>
  emit('midi-message', { type: 'on', pitch, velocity: 80, time: 0 })
const release = (pitch: number) =>
  emit('midi-message', { type: 'off', pitch, velocity: 0, time: 0 })

const go = async (path: string, heading?: string) => {
  await app.browser.execute((path) => (window.location.href = path), path)
  if (heading)
    await app.browser.waitUntil(
      async () => (await title(app.browser)) === heading,
      { timeout: 15_000 },
    )
}
const bodyText = () =>
  app.browser.execute(() => document.body.innerText) as Promise<string>

test('Settings lists the connected keyboard', async () => {
  const { browser } = app
  await browser.$('h1').waitForDisplayed({ timeout: 15_000 })
  await go('/settings', 'Settings')
  const toggle = await browser.$('aria/Use a MIDI keyboard')
  await toggle.waitForExist({ timeout: 5000 })
  assert.equal(await toggle.getAttribute('disabled'), null)
  assert.doesNotMatch(await bodyText(), /MIDI isn’t supported/)
  // off until the learner turns it on; it stays on for the tests below
  await toggle.click()
  await plug()
  await browser.waitUntil(
    async () => /Test Keyboard[\s\S]*Connected/.test(await bodyText()),
    { timeout: 5000, timeoutMsg: 'the keyboard never showed as connected' },
  )
  // DESKTOP_SCREENSHOT=path also saves Settings › MIDI next to it
  if (process.env.DESKTOP_SCREENSHOT) {
    await browser.execute(() => document.getElementById('midi')?.scrollIntoView())
    await browser.saveScreenshot(
      process.env.DESKTOP_SCREENSHOT.replace(/\.png$/, '-midi.png'),
    )
  }
})

test('a key on the keyboard answers a note drill', async () => {
  const { browser } = app
  await go('/exercises/notes-treble')
  const game = await browser.$('[data-phase]')
  await game.waitForExist({ timeout: 30_000 })
  await plug()
  await browser.waitUntil(
    async () => (await game.getAttribute('data-phase')) === 'asking',
    { timeout: 60_000 },
  )
  // past the grace time in which an answer is not taken
  await browser.pause(600)
  await press(60)
  await release(60)
  await browser.pause(1000)
  const after = await bodyText()
  assert.match(after, /1 correct|you played C/, after)
})

// "Play C♯5 and A♭5 to go on" → [73, 80]
const STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const pitchesIn = (label: string) =>
  [...label.matchAll(/([A-G])([♯♭]?)(-?\d)/g)].map(
    ([, step, accid, octave]) =>
      (Number(octave) + 1) * 12 +
      STEPS[step as keyof typeof STEPS] +
      (accid === '♯' ? 1 : accid === '♭' ? -1 : 0),
  )

/** Eight bars of C E G E in each hand. */
const piece = () => {
  const note = (step: string, octave: number, staff: number) =>
    `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>1</duration><type>quarter</type><staff>${staff}</staff></note>`
  const hand = (staff: number, octave: number) =>
    ['C', 'E', 'G', 'E'].map((s) => note(s, octave, staff)).join('')
  const bars = Array.from(
    { length: 8 },
    (_, i) =>
      `<measure number="${i + 1}">${i === 0 ? '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><sound tempo="240"/>' : ''}${hand(1, 5)}<backup><duration>4</duration></backup>${hand(2, 3)}</measure>`,
  )
  return `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${bars.join('')}</part></score-partwise>`
}

test('wait mode moves on when the keyboard plays the notes', async () => {
  const { browser } = app
  await go('/', 'Library')
  // the Library's file input, given a file as the file picker would
  await browser.execute((xml) => {
    const input = document.querySelector<HTMLInputElement>(
      '[data-testid="import-input"]',
    )!
    const files = new DataTransfer()
    files.items.add(new File([xml], 'short.musicxml'))
    input.files = files.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }, piece())
  await browser.$('aria/Add to library').click()
  const start = await imported(browser)
  await start.waitForClickable({ timeout: 30_000 })
  await start.click()
  const play = await browser.$('[data-testid="play"]')
  await browser.waitUntil(
    async () => (await play.getAttribute('aria-busy')) !== 'true',
    { timeout: 60_000 },
  )
  await plug()

  await browser.$('aria/Falling notes').click()
  await browser.$('[data-testid="tool-hands"]').click()
  // two elements carry the name; the switch is the one on screen
  for (const element of await browser.$$('aria/Wait mode'))
    if (await element.isDisplayed()) await element.click()
  await browser.keys('Escape')
  await play.click()

  const pill = await browser.$('[data-testid="wait-pill"]')
  await pill.waitForExist({ timeout: 20_000 })
  const at = await pill.getAttribute('data-at')
  const keys = pitchesIn(
    await browser.execute(
      () =>
        document.querySelector('[data-testid="wait-pill"]')?.textContent ?? '',
    ),
  )
  assert.ok(keys.length > 0, 'the pill names the notes to play')
  for (const key of keys) await press(key)
  await browser.waitUntil(
    async () =>
      (await browser.execute(
        () =>
          document
            .querySelector('[data-testid="wait-pill"]')
            ?.getAttribute('data-at') ?? null,
      )) !== at,
    { timeout: 20_000, timeoutMsg: 'wait mode never moved on' },
  )
})
