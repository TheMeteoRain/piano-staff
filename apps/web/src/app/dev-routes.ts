// The developer pages' routes: `virtual:dev-routes` (vite.config.ts), which
// the router adds for developers. The desktop app has no account yet and gets
// dev-routes-off.ts.
import type { RouteRecordRaw } from 'vue-router'

export const devRoutes: RouteRecordRaw[] = [
  {
    path: '/dev',
    name: 'developer',
    component: () => import('@/pages/developer').then((m) => m.DeveloperPage),
  },
  {
    path: '/dev/engine',
    name: 'dev-engine',
    component: () => import('@/pages/dev-engine').then((m) => m.DevEnginePage),
  },
  {
    path: '/dev/ui',
    name: 'dev-ui',
    component: () => import('@/pages/dev-ui').then((m) => m.DevUiPage),
  },
]
