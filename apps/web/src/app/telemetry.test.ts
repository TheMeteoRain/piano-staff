import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  initializeFaro,
  TransportItemType,
  type Faro,
  type TransportItem,
} from '@grafana/faro-web-sdk'
import { memoryPreferences } from '@piano-staff/platform-fake'
import { createMemoryHistory, createRouter } from 'vue-router'
import {
  batches,
  countUsage,
  leaveOutLoadedFiles,
  reportsTo,
  reportSwitches,
  reportWhileAllowed,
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

// before the reporter has started on this page
it('starts reporting only once Help improve Musical Sight is on', () => {
  vi.stubGlobal('localStorage', { removeItem: () => {} })
  const preferences = memoryPreferences()
  preferences.set('sendReports', false)
  const start = vi.fn()
  reportWhileAllowed(preferences, start)
  countUsage('backed-up')
  expect(start).not.toHaveBeenCalled()
  preferences.set('sendReports', true)
  expect(start).toHaveBeenCalledOnce()
  vi.unstubAllGlobals()
})

describe('reporting', () => {
  // the reporter starts once on a page
  const through = vi.fn(async () => new Response(null, { status: 202 }))
  const sent = () =>
    (through.mock.calls as unknown as [string, RequestInit][]).map(
      ([, { headers, body }]) => ({ headers, ...JSON.parse(String(body)) }),
    )
  let api: Faro['api']
  beforeAll(() => {
    vi.stubGlobal('location', { origin: app })
    vi.useFakeTimers()
    const to = { url: `${app}/collect`, through }
    api = initializeFaro({
      app: { name: 'try', version: '1' },
      transports: reportsTo(to),
      batching: batches(to),
      metas: [],
      instrumentations: [],
      sessionTracking: { enabled: false, session: { id: 'visit' } },
    }).api
  })
  afterEach(() => through.mockClear())
  afterAll(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('sends errors at once and page switches in a batch, the way it is given', async () => {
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
  })

  it('reports each use once, as a user action of the visit', async () => {
    // each ends the one before
    countUsage('import-started', 'file')
    countUsage('tool-used', 'loop')
    vi.advanceTimersByTime(1)
    countUsage('tool-used', 'loop')
    countUsage('backed-up')
    // as the reporter does with one that nothing follows
    ;(api.getActiveUserAction() as unknown as { cancel(): void }).cancel()
    await vi.advanceTimersByTimeAsync(5_000)

    expect(sent()).toHaveLength(1)
    expect(sent()[0].headers).toMatchObject({ 'x-faro-session-id': 'visit' })
    const used = sent()[0].events.map(
      (e: { name: string; attributes: Record<string, string>; action: { name: string } }) =>
        `${e.name}: ${e.attributes.userActionName}, ${e.action.name}`,
    )
    expect(used.sort()).toMatchInlineSnapshot(`
      [
        "faro.user.action: backed-up, backed-up",
        "faro.user.action: import-started file, import-started file",
        "faro.user.action: tool-used loop, tool-used loop",
        "faro.user.action: tool-used loop, tool-used loop",
      ]
    `)
  })

  it('stops when Help improve Musical Sight is turned off, forgets the visit, and starts again when on', async () => {
    const kept: Record<string, string> = {
      'com.grafana.faro.session': 'visit',
      'preferences.theme': 'dark',
    }
    vi.stubGlobal(
      'localStorage',
      Object.defineProperty(kept, 'removeItem', {
        value: (key: string) => delete kept[key],
      }),
    )
    const preferences = memoryPreferences()
    const start = vi.fn()
    reportWhileAllowed(preferences, start)
    preferences.set('sendReports', false)
    api.pushError(new Error('unseen'))
    await vi.advanceTimersByTimeAsync(30_000)
    expect(sent()).toEqual([])
    expect(Object.keys(kept)).toEqual(['preferences.theme'])

    preferences.set('sendReports', true)
    api.pushError(new Error('seen'))
    await vi.advanceTimersByTimeAsync(5_000)
    expect(sent().flatMap((s) => s.exceptions ?? []).map((e) => e.value)).toEqual(['seen'])
    // it was running already
    expect(start).not.toHaveBeenCalled()
  })
})
