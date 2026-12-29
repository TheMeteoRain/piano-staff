import { expect, it, vi } from 'vitest'
import { musicOutput, outputName } from '../src/sound-outputs'
import { webViewClicks } from '../src/clicks'

vi.mock('@nativescript/core', () => ({ Utils: {} }))

it('takes headphones before the phone’s speaker, and names them', () => {
  const speaker = { type: 2, name: 'Pixel 7' }
  const wired = { type: 4, name: 'Pixel 7' }
  const bluetooth = { type: 8, name: 'WH-1000XM4' }
  expect(musicOutput([speaker, wired, bluetooth])).toBe(bluetooth)
  expect(musicOutput([{ type: 1, name: 'Earpiece' }, speaker])).toBe(speaker)
  expect([speaker, wired, bluetooth].map(outputName)).toEqual([
    'Phone speaker',
    'Wired headphones',
    'WH-1000XM4',
  ])
})

it('tells the time heard by the device’s clock, however slow the bridge', async () => {
  vi.useFakeTimers({ now: 10_000 })
  const call = vi.fn(async (method: string) => {
    const at = Date.now()
    // the answer takes a while to come over
    await new Promise((done) => setTimeout(done, 80))
    return method === 'clicks.stop' ? null : { heardMs: at - 10_700, at }
  })
  const started = webViewClicks({ call } as never).start(800)
  await vi.advanceTimersByTimeAsync(80)
  const track = await started
  expect(track.heardMs()).toBe(-620)
  await vi.advanceTimersByTimeAsync(1_000)
  expect(track.heardMs()).toBe(380)
  track.stop()
  call.mockClear()
  await vi.advanceTimersByTimeAsync(2_000)
  expect(call).not.toHaveBeenCalled()
  vi.useRealTimers()
})
