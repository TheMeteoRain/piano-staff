import { describe, expect, it } from 'vitest'
import {
  STAFF_NOTES,
  defaultLandmarks,
  isLandmark,
  landmarkCaption,
  landmarks,
  landmarksLine,
  resetSettings,
  setLandmarks,
  staffChartMei,
  stringPreferences,
} from '../src'

const store = () => {
  const stored: Record<string, string> = {}
  const prefs = stringPreferences({
    get: (key) => stored[key],
    set: (key, value) => (stored[key] = value),
    remove: () => {},
  })
  return { stored, prefs }
}

describe('the notes on each staff', () => {
  it('has the drills’ ranges, the treble staff from A3', () => {
    expect(STAFF_NOTES.treble).toHaveLength(17)
    expect(STAFF_NOTES.treble[0]).toBe('A3')
    expect(STAFF_NOTES.treble.at(-1)).toBe('C6')
    expect(STAFF_NOTES.bass[0]).toBe('E2')
    expect(STAFF_NOTES.bass.at(-1)).toBe('C4')
    // middle C once on the grand staff
    expect(STAFF_NOTES.both).toHaveLength(27)
    expect(STAFF_NOTES.both.filter((n) => n === 'C4')).toHaveLength(1)
  })

  it('engraves landmarks in their own mark, each note on its clef', () => {
    const mei = staffChartMei('both', ['C4'])
    expect(mei.match(/type="landmark"/g)).toHaveLength(1)
    expect(mei).toContain('xml:id="n12" type="landmark"')
    // treble staff: E2–B3 are spaces, middle C and up are notes
    const treble = mei.match(/<staff n="1">(.*?)<\/staff>/)![1]!
    expect(treble.match(/<note /g)).toHaveLength(15)
  })
})

describe('landmarks', () => {
  it('start as middle C and treble G, bass F, all three on both', () => {
    const { prefs } = store()
    expect(landmarks(prefs, 'treble')).toEqual(['C4', 'G4'])
    expect(landmarks(prefs, 'bass')).toEqual(['F3', 'C4'])
    expect(landmarks(prefs, 'both')).toEqual(['F3', 'C4', 'G4'])
  })

  it('are kept per staff, low to high, on the device', () => {
    const { stored, prefs } = store()
    setLandmarks(prefs, 'treble', ['E5', 'C4'])
    expect(stored['preferences.landmarksTreble']).toBe('C4,E5')
    expect(landmarks(prefs, 'treble')).toEqual(['C4', 'E5'])
    expect(landmarks(prefs, 'bass')).toEqual(['F3', 'C4'])
    // a new session reads them back
    const again = stringPreferences({ get: (key) => stored[key], set: () => {}, remove: () => {} })
    expect(landmarks(again, 'treble')).toEqual(['C4', 'E5'])
  })

  it('may be none, and reset to the defaults', () => {
    const { prefs } = store()
    setLandmarks(prefs, 'bass', [])
    expect(landmarks(prefs, 'bass')).toEqual([])
    expect(landmarksLine(landmarks(prefs, 'bass'))).toBe('none')
    setLandmarks(prefs, 'bass', defaultLandmarks('bass'))
    expect(landmarks(prefs, 'bass')).toEqual(['F3', 'C4'])
  })

  it('leave out notes the staff does not have', () => {
    const { prefs } = store()
    setLandmarks(prefs, 'bass', ['G4', 'A2'])
    expect(landmarks(prefs, 'bass')).toEqual(['A2'])
  })

  it('on both are the treble staff’s above and the bass staff’s below', () => {
    const { stored, prefs } = store()
    setLandmarks(prefs, 'treble', ['B3', 'C4', 'E5'])
    setLandmarks(prefs, 'bass', ['A2', 'C4'])
    // middle C is drawn on the treble staff: the treble set says
    expect(landmarks(prefs, 'both')).toEqual(['A2', 'C4', 'E5'])
    setLandmarks(prefs, 'bass', ['A2'])
    expect(landmarks(prefs, 'both')).toEqual(['A2', 'C4', 'E5'])

    // choosing on both changes the set of the staff the note is drawn on,
    // and keeps what both doesn't show (treble B3, bass middle C)
    setLandmarks(prefs, 'bass', ['A2', 'C4'])
    setLandmarks(prefs, 'both', ['G2', 'D5'])
    expect(stored['preferences.landmarksTreble']).toBe('B3,D5')
    expect(stored['preferences.landmarksBass']).toBe('G2,C4')
    expect(landmarks(prefs, 'both')).toEqual(['G2', 'D5'])

    // resetting both resets what it shows
    setLandmarks(prefs, 'both', defaultLandmarks('both'))
    expect(landmarks(prefs, 'both')).toEqual(['F3', 'C4', 'G4'])
    expect(landmarks(prefs, 'treble')).toEqual(['B3', 'C4', 'G4'])
    expect(landmarks(prefs, 'bass')).toEqual(['F3', 'C4'])
  })

  it('tell the flash cards which notes are the learner’s', () => {
    const { prefs } = store()
    setLandmarks(prefs, 'treble', ['E5'])
    setLandmarks(prefs, 'bass', ['A2'])
    expect(isLandmark(prefs, 'notes-treble', 'E5')).toBe(true)
    expect(isLandmark(prefs, 'notes-treble', 'C4')).toBe(false)
    // the grand staff shares them
    expect(isLandmark(prefs, 'notes-mixed', 'E5')).toBe(true)
    expect(isLandmark(prefs, 'notes-mixed', 'A2')).toBe(true)
    expect(isLandmark(prefs, 'notes-mixed', 'F3')).toBe(false)
    expect(isLandmark(prefs, 'keys-sharps', 'G')).toBe(false)
  })

  it('are named on the sheet', () => {
    expect(landmarkCaption('C4')).toBe('middle C')
    expect(landmarkCaption('F3')).toBe('bass F')
    expect(landmarkCaption('E5')).toBe('landmark')
    expect(landmarksLine(['C4', 'G4', 'E5'])).toBe('middle C, treble G, E5')
  })

  it('stay when the settings are reset', () => {
    const { prefs } = store()
    setLandmarks(prefs, 'treble', ['E5'])
    resetSettings(prefs)
    expect(landmarks(prefs, 'treble')).toEqual(['E5'])
  })
})
