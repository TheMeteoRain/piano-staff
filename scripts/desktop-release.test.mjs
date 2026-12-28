import { expect, it } from 'vitest'
import { manifest } from './desktop-release.mjs'

const ALL = ['linux', 'windows', 'darwin']
const linux = { path: 'a/Musical Sight_0.9.0_amd64.AppImage', signature: 'L' }
const windows = { path: 'b/Musical Sight_0.9.0_x64-setup.exe', signature: 'W' }
const mac = {
  path: 'c/Musical Sight_0.9.0_universal.app.tar.gz',
  signature: 'M',
}

it('names each signed installer of this version, at its address on GitHub', () => {
  const old = { path: 'a/Musical Sight_0.8.1_amd64.AppImage', signature: 'old' }
  const deb = { path: 'a/Musical Sight_0.9.0_amd64.deb' }
  const at =
    'https://github.com/TheMeteoRain/piano-staff/releases/download/v0.9.0'
  const dmg = { path: 'c/Musical Sight_0.9.0_universal.dmg' }
  const forMac = {
    signature: 'M',
    url: `${at}/Musical-Sight_0.9.0_universal.app.tar.gz`,
  }
  expect(manifest('0.9.0', ALL, [old, deb, linux, windows, dmg, mac])).toEqual({
    version: '0.9.0',
    platforms: {
      'linux-x86_64-appimage': {
        signature: 'L',
        url: `${at}/Musical-Sight_0.9.0_amd64.AppImage`,
      },
      'windows-x86_64-nsis': {
        signature: 'W',
        url: `${at}/Musical-Sight_0.9.0_x64-setup.exe`,
      },
      'darwin-aarch64-app': forMac,
      'darwin-x86_64-app': forMac,
    },
  })
})

it('refuses a release where an installer is missing or unsigned', () => {
  expect(() => manifest('0.9.0', ALL, [linux])).toThrow('No signed -setup.exe')
  expect(() => manifest('0.9.0', ALL, [linux, windows])).toThrow(
    'No signed .app.tar.gz',
  )
  expect(() => manifest('0.9.0', ALL, [windows, { path: linux.path }])).toThrow(
    'No signed .AppImage',
  )
})

it('adds the Mac app and the others to one list, whichever comes first', () => {
  const all = manifest('0.9.0', ALL, [linux, windows, mac])
  const others = manifest('0.9.0', ['linux', 'windows'], [linux, windows])
  expect(Object.keys(others.platforms)).toEqual([
    'linux-x86_64-appimage',
    'windows-x86_64-nsis',
  ])
  expect(manifest('0.9.0', ['darwin'], [mac], others)).toEqual(all)
  const onlyMac = manifest('0.9.0', ['darwin'], [mac])
  expect(
    manifest('0.9.0', ['linux', 'windows'], [linux, windows], onlyMac),
  ).toEqual(all)
})
