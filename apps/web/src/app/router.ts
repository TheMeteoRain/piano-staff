import {
  createRouter,
  createWebHistory,
  type NavigationGuard,
  type RouteRecordRaw,
} from 'vue-router'
import { cheatSheet, drill, isTopic } from '@piano-staff/core'
import { LibraryPage } from '@/pages/library'
import { notFound } from '@/shared/lib/not-found'
import { adapters } from 'virtual:adapters'
import { devRoutes } from 'virtual:dev-routes'
import { developmentTools } from '@/shared/lib/development-tools'
import { backClosesFirst } from '@/shared/lib/back-closes'

/** Page not found, unless `exists` finds what the address names. When the
 * device can't be read, the page itself says what is wrong. */
const onlyIf =
  (exists: (id: string) => Promise<boolean>): NavigationGuard =>
  async (to) =>
    (await exists(String(Object.values(to.params)[0])).catch(() => true))
      ? true
      : notFound(to)
const pieceExists = async (id: string) => !!(await adapters.scores.get(id))

const routes: RouteRecordRaw[] = [
  {
    // no component of its own, so Library stays the active nav item on Shared
    path: '/',
    children: [
      {
        path: '',
        name: 'library',
        component: LibraryPage,
        // a collection's older address
        beforeEnter: (to) =>
          typeof to.query.collection === 'string'
            ? `/collections/${encodeURIComponent(to.query.collection)}`
            : true,
      },
      {
        path: 'shared',
        name: 'shared',
        component: () => import('@/pages/shared').then((m) => m.SharedPage),
      },
    ],
  },
  {
    // no component of its own, so Collections stays the active nav item on
    // a collection's page
    path: '/collections',
    children: [
      {
        path: '',
        name: 'collections',
        component: () =>
          import('@/pages/collections').then((m) => m.CollectionsPage),
      },
      // a collection is the Library's page over its pieces
      {
        path: ':collection',
        name: 'collection',
        component: LibraryPage,
        beforeEnter: onlyIf(async (id) =>
          (await adapters.collections.list()).some((c) => c.id === id),
        ),
      },
    ],
  },
  {
    path: '/practice/:piece',
    name: 'practice-piece',
    component: () => import('@/pages/practice').then((m) => m.PracticePage),
    meta: { fullscreen: true },
    beforeEnter: onlyIf(pieceExists),
  },
  {
    // a score of Shared that isn't in the Library
    path: '/practice/shared/:score',
    name: 'practice-shared',
    component: () => import('@/pages/practice').then((m) => m.PracticePage),
    meta: { fullscreen: true },
    // one added since has a place and practice time of its own
    beforeEnter: async (to) => {
      const own = (await adapters.scores.list().catch(() => [])).find(
        (p) =>
          typeof p.source === 'object' &&
          'shared' in p.source &&
          p.source.shared === to.params.score,
      )
      return own ? { name: 'practice-piece', params: { piece: own.id }, replace: true } : true
    },
  },
  {
    path: '/edit/:piece',
    name: 'edit-piece',
    component: () => import('@/pages/editor').then((m) => m.EditorPage),
    meta: { fullscreen: true },
    beforeEnter: onlyIf(async (id) => id === 'new' || pieceExists(id)),
  },
  {
    // no component of its own, so Exercises stays the active nav item on
    // its cheat sheets
    path: '/exercises',
    children: [
      {
        path: '',
        name: 'exercises',
        component: () =>
          import('@/pages/exercises').then((m) => m.ExercisesPage),
      },
      {
        path: 'cheat-sheets/:sheet',
        name: 'cheat-sheet',
        component: () =>
          import('@/pages/cheat-sheet').then((m) => m.CheatSheetPage),
        beforeEnter: (to) =>
          cheatSheet(String(to.params.sheet)) ? true : '/exercises',
      },
    ],
  },
  {
    path: '/exercises/results/:id',
    name: 'results',
    component: () => import('@/pages/results').then((m) => m.ResultsPage),
    meta: { fullscreen: true },
    beforeEnter: onlyIf(async (id) =>
      (await adapters.drillResults.list()).some((r) => r.id === id),
    ),
  },
  {
    path: '/exercises/:drill',
    name: 'game',
    component: () => import('@/pages/game').then((m) => m.GamePage),
    meta: { fullscreen: true },
    beforeEnter: (to) => (drill(String(to.params.drill)) ? true : notFound(to)),
  },
  {
    path: '/exercises/:drill/cards',
    name: 'flash-cards',
    component: () => import('@/pages/flash-cards').then((m) => m.FlashCardsPage),
    meta: { fullscreen: true },
    // a drill without flash cards leads to Exercises
    beforeEnter: (to) => {
      const id = String(to.params.drill)
      if (isTopic(id)) return true
      return drill(id) ? '/exercises' : notFound(to)
    },
  },
  {
    path: '/progress',
    name: 'progress',
    component: () => import('@/pages/progress').then((m) => m.ProgressPage),
  },
  {
    path: '/profile',
    name: 'profile',
    component: () => import('@/pages/profile').then((m) => m.ProfilePage),
  },
  {
    path: '/privacy',
    redirect: '/settings/privacy',
  },
  {
    path: '/settings',
    name: 'settings',
    component: () => import('@/pages/settings').then((m) => m.SettingsPage),
    // About › Update log, Privacy and Open-source licences: in the Settings column, pages of their own on phone
    children: [
      {
        path: 'updates',
        name: 'update-log',
        component: () => import('@/pages/settings').then((m) => m.UpdateLogView),
      },
      {
        path: 'licences',
        name: 'licences',
        component: () => import('@/pages/settings').then((m) => m.LicencesView),
      },
      {
        path: 'privacy',
        name: 'privacy',
        component: () => import('@/pages/settings').then((m) => m.PrivacyView),
      },
    ],
  },
]

// the developer pages, for developers
if (developmentTools) routes.push(...devRoutes)
routes.push({
  path: '/:path(.*)*',
  name: 'not-found',
  component: () => import('@/pages/not-found').then((m) => m.NotFoundPage),
})

// listens before the router does
const navigated = backClosesFirst()
export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})
router.afterEach(navigated)
