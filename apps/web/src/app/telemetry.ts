import { TransportItemType, type BeforeSendHook } from '@grafana/faro-web-sdk'

type Values = Record<string, unknown>

/** Whether this is one of the app's own files, such as a piano sample, that
 * loaded: there are hundreds a visit, and they say nothing. */
function loadedFile(url: unknown, status: unknown) {
  const { origin, pathname } = new URL(String(url), location.href)
  return (
    origin === location.origin &&
    !pathname.startsWith('/api/') &&
    Number(status) >= 200 &&
    Number(status) < 400
  )
}
const loadedRequest = (a: Values) =>
  loadedFile(a['url.full'], a['http.response.status_code'])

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
