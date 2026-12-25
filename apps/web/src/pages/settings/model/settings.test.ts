import { expect, it } from 'vitest'
import { CATEGORIES, SETTINGS } from './settings'

// The unit tests build like a release (no DEVELOPMENT_TOOLS): Settings has
// no Developer category or row.
it.skipIf(import.meta.env.DEVELOPMENT_TOOLS === 'true')(
  'a build without developer tools has no Developer category in Settings',
  () => {
    expect(CATEGORIES.map((c) => c.id)).not.toContain('developer')
    expect(SETTINGS.filter((s) => s.category === 'developer')).toEqual([])
  },
)
