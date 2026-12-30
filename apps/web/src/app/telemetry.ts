import {
  faro,
  FetchTransport,
  getTransportBody,
  getWebInstrumentations,
  genShortID,
  initializeFaro,
  NavigationInstrumentation,
  type Observable,
  TransportItemType,
  UserActionState,
  type BeforeSendHook,
  type UserActionInternalInterface,
  type TransportItem,
} from '@grafana/faro-web-sdk'
import { TracingInstrumentation } from '@grafana/faro-web-tracing'
import type { CountUsage, Preferences } from '@piano-staff/core'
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
  /** sends the reports; the browser's own when left out */
  through?: typeof fetch
}

/** Sends reports to Grafana: errors at once, everything else in batches. */
class Reports extends FetchTransport {
  constructor(
    readonly to: Collector,
    readonly errors = false,
  ) {
    super({ url: to.url })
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
    const { url, through } = this.to
    if (!through) return super.send(items)
    await through(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-faro-session-id': items[0]!.meta.session?.id ?? '',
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

/** the reporter has an api that does nothing until it starts */
const started = () => !!faro.config

/** Reports while the learner lets it (Settings › App › Help improve Musical Sight): turning
 * it off stops at once and forgets the visit's number. `start` starts the
 * reporter. */
export function reportWhileAllowed(preferences: Preferences, start: () => void) {
  const follow = (allowed: boolean) => {
    if (!allowed) {
      if (started()) faro.pause()
      for (const key of Object.keys(localStorage))
        if (key.startsWith('com.grafana.faro.')) localStorage.removeItem(key)
    } else if (started()) faro.unpause()
    else start()
  }
  follow(preferences.get('sendReports'))
  preferences.watch('sendReports', follow)
}

/** Reports a use as one of Grafana's user actions, tied to the visit, in
 * builds that report. The reporter times it and joins the requests and errors
 * that follow at once. */
export const countUsage: CountUsage = (name, detail) => {
  if (!started()) return
  const action = detail ? `${name} ${detail}` : name
  // it takes one at a time: the next use ends the one before
  const before = faro.api.getActiveUserAction()
  ;(before as UserActionInternalInterface | undefined)?.end()
  const running = faro.api.startUserAction(action) as Observable | undefined
  // it drops an action that nothing follows
  running
    ?.filter((state) => state === UserActionState.Cancelled)
    .first()
    .subscribe(() => reportAction(action))
}

/** The report the reporter itself sends when an action ends. */
function reportAction(name: string) {
  const now = String(Date.now())
  const id = genShortID()
  faro.api.pushEvent(
    'faro.user.action',
    {
      userActionName: name,
      userActionStartTime: now,
      userActionEndTime: now,
      userActionDuration: '0',
      userActionTrigger: 'faroApiCall',
      userActionImportance: 'normal',
    },
    undefined,
    {
      // the same use again counts again
      skipDedupe: true,
      customPayloadTransformer: (payload) => ({ ...payload, action: { id, name } }),
    },
  )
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

/** Starts reporting, while the learner lets it, with the errors from before. */
export function report(
  preferences: Preferences,
  through: typeof fetch | undefined,
  errors: Error[],
) {
  const to = { url: import.meta.env.VITE_FARO_URL, through }
  reportWhileAllowed(preferences, () => {
    initializeFaro({
      app: {
        name: import.meta.env.VITE_FARO_APP_NAME,
        version: __APP_VERSION__,
        // a dev server reports too, when its .env file says so
        environment: import.meta.env.DEV ? 'development' : 'production',
        // the desktop app is this same build in a window
        namespace: import.meta.env.MODE === 'tauri' ? 'desktop' : 'web',
      },
      transports: reportsTo(to),
      batching: batches(to),
      beforeSend: leaveOutLoadedFiles,
      sessionTracking: { samplingRate: 1, persistent: true },
      instrumentations: [
        // its own reporter of page switches misses the router's
        ...getWebInstrumentations().filter(
          (one) => !(one instanceof NavigationInstrumentation),
        ),
        new TracingInstrumentation(),
      ],
    })
    for (const error of errors.splice(0)) faro.api.pushError(error)
  })
}
