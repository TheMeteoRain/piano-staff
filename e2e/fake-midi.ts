import { expect, type Page } from '@playwright/test'

/** Gives the page a Web MIDI with one connected keyboard, in every browser
 * (WebKit has none of its own), before the app starts, and turns on "Use a
 * MIDI keyboard" unless the test chose. Returns functions that play its
 * keys. */
export async function fakeMidi(page: Page, name = 'Test Keyboard') {
  await page.addInitScript((name) => {
    localStorage['preferences.useMidi'] ??= 'true'
    const input = Object.assign(new EventTarget(), {
      id: 'test',
      name,
      type: 'input',
      state: 'connected',
    })
    const access = {
      inputs: new Map([['test', input]]),
      outputs: new Map(),
      sysexEnabled: false,
      onstatechange: null,
    }
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      value: async () => access,
    })
    Object.assign(window, {
      testMidi(status: number, pitch: number, velocity: number) {
        const event = new Event('midimessage')
        Object.defineProperty(event, 'data', {
          value: new Uint8Array([status, pitch, velocity]),
        })
        input.dispatchEvent(event)
      },
    })
  }, name)
  const send = (status: number, pitch: number, velocity: number) =>
    page.evaluate(
      ([s, p, v]) =>
        (
          window as unknown as {
            testMidi: (s: number, p: number, v: number) => void
          }
        ).testMidi(s!, p!, v!),
      [status, pitch, velocity],
    )
  return {
    press: (pitch: number) => send(0x90, pitch, 80),
    release: (pitch: number) => send(0x80, pitch, 0),
  }
}

/** Counts the sounds the page starts (Web Audio buffer sources: piano
 * notes), the metronome's clicks (short noise bursts) and the piano samples it
 * decodes, so a test can wait for the piano to load and then see a note
 * sound. */
export async function countSounds(page: Page) {
  await page.addInitScript(() => {
    const counts = { started: 0, clicks: 0, decoding: 0, decoded: 0 }
    Object.assign(window, { testSounds: counts })
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      // a click is a few milliseconds of noise; a piano sample lasts seconds
      if ((this.buffer?.duration ?? 0) < 0.1) counts.clicks++
      else counts.started++
      return start.apply(this, args)
    }
    const decode = BaseAudioContext.prototype.decodeAudioData
    BaseAudioContext.prototype.decodeAudioData = function (
      this: BaseAudioContext,
      ...args: Parameters<typeof decode>
    ) {
      counts.decoding++
      return decode.apply(this, args).finally(() => {
        counts.decoding--
        counts.decoded++
      })
    } as typeof decode
  })
  return () =>
    page.evaluate(
      () =>
        (
          window as unknown as {
            testSounds: {
              started: number
              clicks: number
              decoding: number
              decoded: number
            }
          }
        ).testSounds,
    )
}

type Sounds = Awaited<ReturnType<typeof countSounds>>

/** Waits until the page has started loading the piano, not until all of it is
 * in: a note pressed before its sample is sounds once it is. */
export const pianoLoads = (sounds: Sounds) =>
  expect.poll(async () => (await sounds()).decoded, { timeout: 60_000 }).toBeGreaterThan(0)

/** Waits until this many notes have sounded since the page opened, on a slow
 * machine a while after they were pressed. */
export const sounded = (sounds: Sounds, notes: number) =>
  expect.poll(async () => (await sounds()).started, { timeout: 60_000 }).toBe(notes)
