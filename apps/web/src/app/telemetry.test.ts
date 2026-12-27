import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { TransportItemType, type TransportItem } from '@grafana/faro-web-sdk'
import { leaveOutLoadedFiles } from './telemetry'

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
  beforeAll(() => vi.stubGlobal('location', { origin: app, href: `${app}/` }))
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
