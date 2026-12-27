import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { TransportItemType, type TransportItem } from '@grafana/faro-web-sdk'
import { initializeFaro } from '@grafana/faro-web-sdk'
import { createMemoryHistory, createRouter } from 'vue-router'
import {
  batches,
  countUsage,
  leaveOutLoadedFiles,
  reportsTo,
  reportSwitches,
  startCounting,
} from './telemetry'

const app = 'https://app.test'
const sample = `${app}/piano/splendid-grand-piano/PP%20F0.ogg`
const item = (type: TransportItemType, payload: object) =>
  ({ type, payload, meta: {} }) as TransportItem
const event = (name: string, attributes: Record<string, string>) =>
  item(TransportItemType.EVENT, { name, attributes })
const request = (url: string, status?: number) =>
  event('faro.tracing.fetch', {
    'url.full': url,
    ...(status && { 'http.response.status_code': String(status) }),
  })
const span = (url: string, status?: number) => ({
  attributes: [
    { key: 'url.full', value: { stringValue: url } },
    ...(status
      ? [{ key: 'http.response.status_code', value: { intValue: status } }]
      : []),
  ],
})
const trace = (...spans: object[]) =>
  item(TransportItemType.TRACE, {
    resourceSpans: [{ scopeSpans: [{ spans }] }],
  })

describe('leaveOutLoadedFiles', () => {
  beforeAll(() => vi.stubGlobal('location', { host: 'app.test', href: `${app}/` }))
  afterAll(() => vi.unstubAllGlobals())

  it('leaves out the app’s files that loaded', () => {
    expect(leaveOutLoadedFiles(request(sample, 200))).toBeNull()
    expect(leaveOutLoadedFiles(trace(span(sample, 200)))).toBeNull()
    for (const responseStatus of ['200', '0', 'unknown'])
      expect(
        leaveOutLoadedFiles(
          event('faro.performance.resource', { name: sample, responseStatus }),
        ),
      ).toBeNull()
  })

  it('keeps files that failed, the server’s answers and everything else', () => {
    for (const kept of [
      request(sample, 404),
      request(sample), // no answer at all
      trace(span(sample, 500)),
      trace(span(sample)),
      event('faro.performance.resource', {
        name: sample,
        responseStatus: '404',
      }),
      request(`${app}/api/v1/sync`, 200),
      request('https://elsewhere.test/file', 200),
      event('session_start', {}),
      item(TransportItemType.EXCEPTION, { type: 'Error', value: 'broken' }),
    ])
      expect(leaveOutLoadedFiles(kept)).toEqual(kept)
  })

  it('takes only the loaded files out of a trace', () => {
    const left = leaveOutLoadedFiles(
      trace(span(sample, 200), span(sample, 404)),
    )
    expect(left?.payload).toEqual(trace(span(sample, 404)).payload)
  })
})

describe('counting what is used', () => {
  it('counts each use, with nothing about the visit', async () => {
    const sent = vi.fn(async () => new Response(null, { status: 202 }))
    vi.stubGlobal('fetch', sent)
    vi.useFakeTimers()
    startCounting({ name: 'try', version: '1' }, { url: `${app}/collect` })
    countUsage('tool-used', 'loop')
    countUsage('tool-used', 'loop')
    countUsage('backed-up')
    await vi.advanceTimersByTimeAsync(29_000)
    expect(sent).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(2_000)
    vi.useRealTimers()
    const calls = sent.mock.calls as unknown as [string, RequestInit][]
    expect(calls).toHaveLength(1)
    const { meta, events } = JSON.parse(String(calls[0]![1].body))
    // the app and the reporter's own version, no visit, page or browser
    expect(Object.keys(meta).sort()).toEqual(['app', 'sdk'])
    expect(
      events.map((e: { name: string; attributes?: object }) => [e.name, e.attributes]),
    ).toEqual([
      ['tool-used', { detail: 'loop' }],
      ['tool-used', { detail: 'loop' }],
      ['backed-up', undefined],
    ])
    // the collector refuses reports without one; everyone's is the same
    expect(calls[0]![1].headers).toMatchObject({
      'x-faro-session-id': 'usage',
    })
    vi.unstubAllGlobals()
  })
})

describe('reporting', () => {
  it('sends errors at once and page switches in a batch, the way it is given', async () => {
    const through = vi.fn(async () => new Response(null, { status: 202 }))
    vi.stubGlobal('location', { origin: app })
    vi.useFakeTimers()
    const to = { url: `${app}/collect`, through }
    const { api } = initializeFaro({
      app: { name: 'try', version: '1' },
      transports: reportsTo(to),
      batching: batches(to),
      metas: [],
      instrumentations: [],
      sessionTracking: { enabled: false, session: { id: 'visit' } },
    })
    const sent = () =>
      (through.mock.calls as unknown as [string, RequestInit][]).map(
        ([, { headers, body }]) => ({ headers, ...JSON.parse(String(body)) }),
      )

    const component = { template: '' }
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/shared', component },
        { path: '/practice/:piece', component },
      ],
    })
    reportSwitches(router)
    for (const to of ['/shared?q=moon', '/practice/a', '/practice/b', '/shared'])
      await router.push(to)
    api.pushError(new Error('broken'))
    await vi.advanceTimersByTimeAsync(100)
    expect(sent()).toHaveLength(1)
    expect(sent()[0].exceptions[0].value).toBe('broken')

    await vi.advanceTimersByTimeAsync(5_000)
    vi.useRealTimers()
    expect(sent()).toHaveLength(2)
    expect(sent()[1].exceptions).toBeUndefined()
    expect(
      sent()[1].events.map(
        (e: { attributes: Record<string, string> }) =>
          `${e.attributes.fromUrl} ${e.attributes.toUrl}`,
      ),
    ).toEqual([
      `${app}/shared ${app}/practice/*`,
      `${app}/practice/* ${app}/shared`,
    ])
    vi.unstubAllGlobals()
  })
})
