import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_PREFERENCES, type Preferences } from '@piano-staff/core'

/** Behaviour every Preferences adapter must share; run it in each adapter's
 * tests. `make` returns an `open` function over fresh, empty storage; each
 * call of `open` reads that same storage again, as after a restart. */
export function preferencesContract(
  name: string,
  make: () => () => Preferences,
) {
  describe(`${name} meets the Preferences contract`, () => {
    it('starts with the defaults', () => {
      const prefs = make()()
      for (const key of Object.keys(DEFAULT_PREFERENCES) as Array<
        keyof typeof DEFAULT_PREFERENCES
      >)
        expect(prefs.get(key)).toBe(DEFAULT_PREFERENCES[key])
    })

    it('keeps each value across a restart', () => {
      const open = make()
      const prefs = open()
      prefs.set('theme', 'dark')
      prefs.set('whitePaper', false)
      prefs.set('barNumbers', 'every')
      prefs.set('weightMisses', true)
      prefs.set('profileName', 'Akash')
      prefs.set('ownPace', true)
      prefs.set('noteTravelSeconds', 6)
      prefs.set('noteWaitSeconds', 0)
      prefs.set('noteAnswerSeconds', 8)
      prefs.set('roundLength', 35)
      prefs.set('noteSounds', false)
      prefs.set('useMidi', false)
      const again = open()
      expect(again.get('theme')).toBe('dark')
      expect(again.get('whitePaper')).toBe(false)
      expect(again.get('barNumbers')).toBe('every')
      expect(again.get('profileName')).toBe('Akash')
      expect(again.get('weightMisses')).toBe(true)
      expect(again.get('ownPace')).toBe(true)
      expect(again.get('noteTravelSeconds')).toBe(6)
      expect(again.get('noteWaitSeconds')).toBe(0)
      expect(again.get('noteAnswerSeconds')).toBe(8)
      expect(again.get('roundLength')).toBe(35)
      expect(again.get('noteSounds')).toBe(false)
      expect(again.get('useMidi')).toBe(false)
    })

    it('forgets every value, telling watchers, also ones another window set', () => {
      const open = make()
      const prefs = open()
      prefs.set('theme', 'dark')
      prefs.get('profileName')
      open().set('profileName', 'Akash')
      const listener = vi.fn()
      prefs.watch('theme', listener)
      prefs.clear()
      expect(listener.mock.calls).toEqual([['system']])
      expect(prefs.get('theme')).toBe('system')
      expect(open().get('theme')).toBe('system')
      expect(open().get('profileName')).toBe('')
      prefs.set('theme', 'dark')
      expect(open().get('theme')).toBe('dark')
    })

    it('tells watchers about new values until they stop', () => {
      const prefs = make()()
      const listener = vi.fn()
      const stop = prefs.watch('theme', listener)
      prefs.set('theme', 'light')
      prefs.set('theme', 'light')
      prefs.set('whitePaper', false)
      stop()
      prefs.set('theme', 'dark')
      expect(listener.mock.calls).toEqual([['light']])
    })
  })
}
