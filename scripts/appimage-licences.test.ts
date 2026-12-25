import { expect, it } from 'vitest'
import { systemParts } from './appimage-licences'

const packages = [
  { name: 'libpango-1.0-0', source: 'pango1.0', version: '1.50.6' },
  { name: 'libcairo2', source: 'cairo', version: '1.16.0' },
  { name: 'libcairo-gobject2', source: 'cairo', version: '1.16.0' },
]

it('lists each project once, by name', () => {
  expect(
    systemParts(packages, {
      cairo: 'MPL-1.1',
      'pango1.0': 'LGPL-2.1-or-later',
    }),
  ).toEqual([
    { name: 'cairo', version: '1.16.0', licence: 'MPL-1.1' },
    { name: 'pango1.0', version: '1.50.6', licence: 'LGPL-2.1-or-later' },
  ])
})

it('fails when a project has no licence, naming it', () => {
  expect(() => systemParts(packages, { cairo: 'MPL-1.1' })).toThrow('pango1.0')
})
