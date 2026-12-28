// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck
import { clientsClaim } from 'workbox-core'
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { CacheFirst, NetworkFirst } from 'workbox-strategies'

// Give TypeScript the correct global.
declare let self: ServiceWorkerGlobalScope

// Precache every asset in the injected manifest. Workbox keys each entry by its
// content revision, so on update only entries whose revision changed are
// downloaded; unchanged files are served from cache.
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)

// manifest.json must always be fresh: it holds the app and store metadata. It
// is excluded from the precache (globIgnores in apps/web/vite.config.ts) and
// served network-first, from the runtime cache only when offline. version.json
// and assetlinks.json aren't precached either; they have no route and always
// come from the network.
registerRoute(
  ({ url }) =>
    url.pathname === '/manifest.json' ||
    url.pathname === '/manifest.webmanifest',
  new NetworkFirst({ cacheName: 'app-metadata' }),
)

// Piano samples outside the precached layer are kept once fetched; they never
// change, so the cached copy is always right.
registerRoute(
  ({ url }) => url.pathname.startsWith('/piano/'),
  new CacheFirst({ cacheName: 'piano-samples' }),
)

// SPA navigations — including deep links and offline reloads — resolve to the
// precached app shell. In dev the precache manifest is empty (the vite server
// handles navigation itself), so index.html isn't precached; only register this
// for production builds to avoid a non-precached-url error. Pages under /api are
// the server's: signing in with Google leaves and comes back through them.
if (import.meta.env.PROD) {
  registerRoute(
    new NavigationRoute(createHandlerBoundToURL('index.html'), {
      denylist: [/^\/api\//],
    }),
  )
}

// A new version waits until the app says that nothing is going on (app/pwa.ts),
// or every tab is closed; then it takes over the open tabs, which reload.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting()
})
clientsClaim()
