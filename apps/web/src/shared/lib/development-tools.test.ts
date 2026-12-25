import { ACCOUNT_KEY } from '@piano-staff/core'
import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

it.skipIf(import.meta.env.DEVELOPMENT_TOOLS === 'true')(
  'shows developer pages only to an account with the permission',
  async () => {
    const kept: [string | null, boolean][] = [
      [null, false],
      ['{"id":"1","email":"a@x","name":"A"}', false],
      ['{"id":"1","email":"a@x","name":"A","developer":true}', true],
      ['not JSON', false],
    ]
    for (const [user, developer] of kept) {
      vi.stubGlobal('localStorage', {
        getItem: (key: string) => (key === ACCOUNT_KEY ? user : null),
      })
      vi.resetModules()
      const { developmentTools } = await import('./development-tools')
      expect(developmentTools).toBe(developer)
    }
  },
)
