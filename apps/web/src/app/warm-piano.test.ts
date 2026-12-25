import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sampleRequest } from '@piano-staff/engine/player'
import { allFiles } from '@piano-staff/engine/samples'
import { warmPiano } from './warm-piano'

const now = (start: () => void) => start()
const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve()
}

describe('warmPiano', () => {
  // urls fetched in order, and the answers still to give
  let fetched: string[]
  let answers: (() => void)[]
  let inFlight: number
  let most: number
  let stored: Set<string>
  const stub = (connection?: object) => {
    vi.stubGlobal('navigator', { connection, storage: { persist: vi.fn() } })
    vi.stubGlobal('caches', {
      open: async () => ({ put: async (url: string) => void stored.add(url) }),
      match: async (url: string) =>
        stored.has(url) ? new Response() : undefined,
    })
    vi.stubGlobal('fetch', (url: string) => {
      fetched.push(url)
      most = Math.max(most, ++inFlight)
      return new Promise<Response>((done) =>
        answers.push(() => {
          inFlight--
          done(new Response('ogg'))
        }),
      )
    })
  }
  // answers the fetches one by one until the warm-up is done
  const finish = async (warming: Promise<void>) => {
    let done = false
    void warming.then(() => (done = true))
    while (!done) {
      await settle()
      answers.shift()?.()
    }
  }
  beforeEach(() => {
    fetched = []
    answers = []
    inFlight = 0
    most = 0
    stored = new Set()
  })
  afterEach(() => vi.unstubAllGlobals())

  it('fetches nothing under Data Saver', async () => {
    stub({ saveData: true })
    await warmPiano('/piano', now)
    expect(fetched).toEqual([])
  })

  it('fetches each missing file once, six at a time', async () => {
    stub()
    await finish(warmPiano('/piano', now))
    expect(fetched).toHaveLength(allFiles().length)
    expect(new Set(fetched).size).toBe(fetched.length)
    expect(most).toBe(6)
    expect(stored.size).toBe(fetched.length)
  })

  it('skips files already cached', async () => {
    stub()
    const [first, ...rest] = allFiles()
    stored.add(`/piano/${encodeURIComponent(first!)}`)
    await finish(warmPiano('/piano', now))
    expect(fetched).toHaveLength(rest.length)
    expect(fetched).not.toContain(`/piano/${encodeURIComponent(first!)}`)
  })

  it("starts a screen's request before any queued warm-up file", async () => {
    stub()
    const warming = warmPiano('/piano', now)
    await settle()
    expect(fetched).toHaveLength(6)
    const screen = sampleRequest(
      'screen',
      async () => void fetched.push('screen'),
      true,
    )
    answers.shift()!()
    await settle()
    expect(fetched[6]).toBe('screen')
    await screen
    await finish(warming)
  })
})
