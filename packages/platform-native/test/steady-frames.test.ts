import { expect, test } from 'vitest'
import type { ScoreWebView } from '../src/score-webview-host'
import { webViewSteadyFrames } from '../src/steady-frames'

test('frames stay steady until the last holder lets go', () => {
  const asked: unknown[] = []
  const frames = webViewSteadyFrames({
    call: async (_method: string, on: unknown) => asked.push(on),
  } as unknown as ScoreWebView)
  frames.hold()
  frames.hold()
  frames.release()
  expect(asked).toEqual([true])
  frames.release()
  expect(asked).toEqual([true, false])
})
