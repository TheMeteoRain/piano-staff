import {
  faro,
  FetchTransport,
  getTransportBody,
  initializeFaro,
  TransportItemType,
  type BeforeSendHook,
  type BrowserConfig,
  type Faro,
  type TransportItem,
} from '@grafana/faro-web-sdk'
import type { CountUsage } from '@piano-staff/core'
import type { RouteLocationNormalized, Router } from 'vue-router'

type Values = Record<string, unknown>

/** Whether this is one of the app's own files, such as a piano sample, that
 * loaded: there are hundreds a visit, and they say nothing. */
function loadedFile(url: unknown, status: unknown) {
  const { host, pathname } = new URL(String(url), location.href)
  return (
    // the desktop app's calls to its own Rust side are no news either
    (host === location.host || host === 'ipc.localhost') &&
    !pathname.startsWith('/api/') &&
    Number(status) >= 200 &&
    Number(status) < 400
  )
}
const loadedRequest = (a: Values) =>
  loadedFile(a['url.full'], a['http.response.status_code'])

interface Collector {
  url: string
  /** stands in for the visit's number, which the collector insists on */
  visit?: string
  /** sends the reports; the browser's own when left out */
  through?: typeof fetch
}

/** Sends reports to Grafana: errors at once, everything else in batches. */
class Reports extends FetchTransport {
  constructor(
    readonly to: Collector,
    readonly errors = false,
  ) {
    super({
      url: to.url,
      requestOptions: {
        headers: to.visit ? { 'x-faro-session-id': to.visit } : {},
      },
    })
  }

  override isBatched() {
    return !this.errors
  }

  override async send(sent: TransportItem | TransportItem[]) {
    const items = [sent]
      .flat()
      .filter(
        ({ type }) => (type === TransportItemType.EXCEPTION) === this.errors,
      )
    if (!items.length) return
    const { url, visit, through } = this.to
    if (!through) return super.send(items)
    await through(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-faro-session-id': items[0]!.meta.session?.id ?? visit ?? '',
      },
      body: JSON.stringify(getTransportBody(items)),
      // offline; an error here would be reported as the app's, and again
    }).catch(() => undefined)
  }
}
export const reportsTo = (to: Collector) => [
  new Reports(to),
  new Reports(to, true),
]
/** What waits is also sent when the page is hidden or closed. Closing the
 * desktop app's window doesn't count as that, so there less waits. */
export const batches = ({ through }: Collector) => ({
  sendTimeout: through ? 5_000 : 30_000,
  itemLimit: 100,
})

let counter: Faro | undefined

/** Starts sending the counts, from a reporter of their own: a count says what
 * was used, not by whom, so this one doesn't know the visit's number, the
 * page's address or the browser. */
export function startCounting(app: BrowserConfig['app'], to: Collector) {
  counter = initializeFaro({
    app,
    transports: reportsTo({ ...to, visit: 'usage' }),
    batching: batches(to),
    isolate: true,
    preventGlobalExposure: true,
    eventDomain: 'usage',
    metas: [],
    instrumentations: [],
    sessionTracking: { enabled: false },
  })
}

/** Counts a use, in builds that report to Grafana. */
export const countUsage: CountUsage = (name, detail) =>
  // the same use again counts again
  counter?.api.pushEvent(name, detail ? { detail } : undefined, undefined, {
    skipDedupe: true,
  })

/** Counts each page of the navigation opened; what opens inside one (a
 * collection, a round) isn't another. */
export function countPages(router: Router) {
  let last: string | undefined
  router.afterEach(({ path }) => {
    const page = path.split('/')[1] || 'library'
    if (page !== last && PAGES.includes(page)) countUsage('page-opened', page)
    last = page
  })
}

/** Reports each change of page as Grafana's own page switch, which its user
 * journeys follow: by the page's pattern, so not which score. */
export function reportSwitches(router: Router) {
  const page = ({ matched }: RouteLocationNormalized) =>
    matched.at(-1)?.path.replace(/:[^/]+/g, '*')
  router.afterEach((to, from, failure) => {
    if (failure || !page(from) || page(to) === page(from)) return
    faro.api?.pushEvent(
      'faro.navigation',
      {
        fromUrl: location.origin + page(from),
        toUrl: location.origin + page(to),
        sameDocument: 'true',
      },
      undefined,
      { skipDedupe: true },
    )
  })
}
const PAGES = ['library', 'shared', 'collections', 'exercises', 'progress', 'profile', 'settings']

/** Leaves the files that loaded out of what goes to Grafana. A request makes a
 * trace, an event of that trace and a timing; one that failed keeps its trace
 * and event, so a timing without a status can go too. */
export const leaveOutLoadedFiles: BeforeSendHook = (item) => {
  if (item.type === TransportItemType.EVENT) {
    const { name, attributes = {} } = item.payload as {
      name: string
      attributes?: Values
    }
    if (name === 'faro.performance.resource')
      return loadedFile(
        attributes.name,
        Number(attributes.responseStatus) || 200,
      )
        ? null
        : item
    return name.startsWith('faro.tracing.') && loadedRequest(attributes)
      ? null
      : item
  }
  if (item.type !== TransportItemType.TRACE) return item

  const { resourceSpans = [] } = item.payload as {
    resourceSpans?: {
      scopeSpans: {
        spans?: { attributes: { key: string; value: object }[] }[]
      }[]
    }[]
  }
  const left = resourceSpans.map((resource) => ({
    ...resource,
    scopeSpans: resource.scopeSpans.map((scope) => ({
      ...scope,
      spans: scope.spans?.filter(
        ({ attributes }) =>
          !loadedRequest(
            Object.fromEntries(
              attributes.map(({ key, value }) => [
                key,
                Object.values(value)[0],
              ]),
            ),
          ),
      ),
    })),
  }))
  return left.some((r) => r.scopeSpans.some((s) => s.spans?.length))
    ? {
        ...item,
        payload: {
          ...item.payload,
          resourceSpans: left,
        } as typeof item.payload,
      }
    : null
}
