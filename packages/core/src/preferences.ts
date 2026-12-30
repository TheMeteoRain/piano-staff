import { ROUND_LENGTH } from './drill-round'
import type { PageImageType } from './export'
import type { PreferenceKey, Preferences } from './ports/preferences'
import type { NamedNotes, NamePlace, NoteLook, StaffChoice } from './staff-notes'

export type Theme = 'system' | 'light' | 'dark'
export type BarNumbers = 'lines' | 'every'
/** how the practice sheet lays out the music: pages down the screen, two
 * printed pages side by side, or one line */
export type SheetLayout = 'page' | 'two-pages' | 'continuous'

/** how a list of pieces shows them: each piece's first line of music, its
 * first page, or its name alone */
export type BrowseLook = 'lines' | 'pages' | 'names'

export interface PreferenceValues {
  /** follow the device's light or dark setting, or keep one */
  theme: Theme
  /** in dark mode, notation stays black on white (DESIGN.md, The White
   * Paper Rule); off, it matches the theme */
  whitePaper: boolean
  /** the score numbers the first bar of each line, as printed music does,
   * or every bar */
  barNumbers: BarNumbers
  /** ask missed items more often in the next rounds; off, every item is
   * as likely */
  weightMisses: boolean
  /** the local profile's name; empty until the learner gives one */
  profileName: string
  /** when the learner last changed it (ISO), for sync; empty until they do */
  profileNameAt: string
  /** note drills: answer the leading note at once, with no time limit and
   * no wait between notes */
  ownPace: boolean
  /** note drills: seconds a note takes to reach the question line */
  noteTravelSeconds: number
  /** practice: playback stops at each note until it is played on a MIDI
   * keyboard; it needs `useMidi` too */
  waitMode: boolean
  /** practice, falling notes: every Play from a pause first plays the
   * lead-in measure; off, only playback from the very start does */
  leadInAfterPause: boolean
  /** practice: an empty measure before every round of a loop */
  loopLeadIn: boolean
  /** note drills: seconds of pause after each answer */
  noteWaitSeconds: number
  /** drills: seconds to answer before the question counts as missed */
  noteAnswerSeconds: number
  /** drills: questions in a round */
  roundLength: number
  /** drills: play the asked note (or chord) on the piano when it is
   * answered */
  noteSounds: boolean
  /** listen to a connected MIDI keyboard; off until the learner turns it on,
   * and the app never asks for MIDI access while it is off */
  useMidi: boolean
  /** practice: the app plays the piece; off, the learner hears only their
   * own keyboard (the metronome keeps its own switch) */
  appSound: boolean
  /** practice: milliseconds the playhead waits for a sound output that is
   * later than the system says, such as some Bluetooth headphones */
  soundDelayMs: number
  /** the outputs calibrated, the one in use last, as JSON (calibration.ts) */
  soundOutputs: string
  /** the name this device counts its practice time under */
  practiceDevice: string
  /** the outputs are known by name, which the learner allowed */
  soundOutputNames: boolean
  /** practice, Page layout: the music on printed pages, as Ctrl+P prints
   * it */
  pageBreaks: boolean
  /** export: the formats last ticked, comma-separated ("pdf,musicxml") */
  exportFormats: string
  /** export: page images as PNG or SVG */
  exportImage: PageImageType
  /** helper guides (a guide, a tip, a heads-up) the first time the learner
   * does what they're about; off, none shows */
  tipsAndGuides: boolean
  /** the helper guides already dismissed, comma-separated ids */
  seenGuides: string
  /** the first steps are shown on Profile, not folded to their heading */
  firstSteps: boolean
  /** the first steps done, comma-separated ids; they stay done */
  firstStepsDone: string
  /** the Notes on the staff sheet: the staff it showed last */
  notesSheetStaff: StaffChoice
  /** the same sheet: how it draws the notes, which it names and where */
  notesSheetLook: NoteLook
  notesSheetNames: NamedNotes
  notesSheetPlace: NamePlace
  /** how many notes it goes from middle C, up and down */
  notesSheetReach: number
  /** the learner's landmark notes on the treble and the bass staff,
   * comma-separated ("C4,G4"); empty when they chose none. The grand staff
   * shares them (staff-notes.ts) */
  landmarksTreble: string
  landmarksBass: string
  /** the Library, Shared and collections: how pieces show */
  browseLook: BrowseLook
  /** the Library's stages shown in the learner's own order, by comma:
   * "learning,all" */
  ownOrder: string
  /** the app may report errors, speed and use. Only the learner's own switch
   * changes it: not a reset, nor a restored backup */
  sendReports: boolean
}

export const DEFAULT_PREFERENCES: Readonly<PreferenceValues> = {
  theme: 'system',
  whitePaper: true,
  barNumbers: 'lines',
  weightMisses: false,
  profileName: '',
  profileNameAt: '',
  ownPace: false,
  noteTravelSeconds: 3,
  waitMode: false,
  leadInAfterPause: false,
  loopLeadIn: false,
  noteWaitSeconds: 1,
  noteAnswerSeconds: 5,
  roundLength: ROUND_LENGTH,
  noteSounds: true,
  useMidi: false,
  appSound: true,
  soundDelayMs: 0,
  soundOutputs: '',
  practiceDevice: '',
  soundOutputNames: false,
  pageBreaks: false,
  exportFormats: 'pdf',
  exportImage: 'png',
  tipsAndGuides: true,
  seenGuides: '',
  firstSteps: true,
  firstStepsDone: '',
  notesSheetStaff: 'treble',
  notesSheetLook: 'quarter',
  notesSheetNames: 'all',
  notesSheetPlace: 'inside',
  notesSheetReach: 14,
  landmarksTreble: 'C4,G4',
  landmarksBass: 'F3,C4',
  browseLook: 'pages',
  ownOrder: '',
  sendReports: true,
}

type NumberKey = {
  [K in PreferenceKey]: PreferenceValues[K] extends number ? K : never
}[PreferenceKey]

/** The values a number setting may take: whole seconds,
 * milliseconds, questions or notes. */
export const PREFERENCE_RANGES: Record<
  NumberKey,
  { min: number; max: number }
> = {
  noteTravelSeconds: { min: 1, max: 10 },
  noteWaitSeconds: { min: 0, max: 10 },
  noteAnswerSeconds: { min: 1, max: 10 },
  roundLength: { min: 5, max: 50 },
  soundDelayMs: { min: 0, max: 500 },
  // from F3 to G4, the first landmarks, out to C2 and C6
  notesSheetReach: { min: 4, max: 14 },
}

// the values a stored string may take; anything else reads as the default
const CHOICES: Partial<Record<PreferenceKey, readonly string[]>> = {
  theme: ['system', 'light', 'dark'],
  barNumbers: ['lines', 'every'],
  exportImage: ['png', 'svg'],
  notesSheetStaff: ['treble', 'bass', 'both'],
  notesSheetLook: ['quarter', 'whole'],
  notesSheetNames: ['all', 'landmarks', 'none'],
  notesSheetPlace: ['inside', 'under'],
  browseLook: ['lines', 'pages', 'names'],
}

/** Where an adapter keeps the strings: localStorage, ApplicationSettings,
 * a Map. */
export interface StringStorage {
  get(key: string): string | undefined
  set(key: string, value: string): void
  remove(key: string): void
}

/** A stored value as its key's type, or undefined when it isn't one the key
 * may take. */
export function readPreference<K extends PreferenceKey>(
  key: K,
  raw: string,
): PreferenceValues[K] | undefined {
  const kind = typeof DEFAULT_PREFERENCES[key]
  let value: unknown = raw
  if (kind === 'boolean') value = raw === 'true'
  else if (kind === 'number') {
    const n = Number(raw)
    const { min, max } = PREFERENCE_RANGES[key as NumberKey]
    value =
      raw !== '' && Number.isFinite(n) && n >= min && n <= max ? n : undefined
  } else if (CHOICES[key] && !CHOICES[key]!.includes(raw)) value = undefined
  return value as PreferenceValues[K] | undefined
}

/** Preferences over a string store, each key saved as `preferences.<key>`.
 * Values set in this session stay readable even if the store refuses them. */
export function stringPreferences(storage: StringStorage): Preferences {
  const values = new Map<PreferenceKey, unknown>()
  const listeners = new Map<PreferenceKey, Set<(value: never) => void>>()

  function read<K extends PreferenceKey>(key: K): PreferenceValues[K] {
    const raw = storage.get(`preferences.${key}`)
    return (raw === undefined ? undefined : readPreference(key, raw)) ??
      DEFAULT_PREFERENCES[key]
  }

  return {
    get(key) {
      if (!values.has(key)) values.set(key, read(key))
      return values.get(key) as PreferenceValues[typeof key]
    },
    set(key, value) {
      if (values.get(key) === value) return
      values.set(key, value)
      storage.set(`preferences.${key}`, String(value))
      listeners.get(key)?.forEach((listener) => listener(value as never))
    },
    clear() {
      for (const key of Object.keys(DEFAULT_PREFERENCES) as PreferenceKey[]) {
        const value = DEFAULT_PREFERENCES[key]
        const changed = (values.get(key) ?? read(key)) !== value
        values.set(key, value)
        storage.remove(`preferences.${key}`)
        if (changed)
          listeners.get(key)?.forEach((listener) => listener(value as never))
      }
    },
    watch(key, listener) {
      const set = listeners.get(key) ?? new Set()
      listeners.set(key, set)
      set.add(listener)
      return () => set.delete(listener)
    },
  }
}

// kept by Reset settings: they aren't on the Settings page, or are a choice
// about privacy
const NOT_SETTINGS: PreferenceKey[] = [
  'profileName',
  'profileNameAt',
  'firstSteps',
  'firstStepsDone',
  'notesSheetStaff',
  'notesSheetLook',
  'notesSheetNames',
  'notesSheetPlace',
  'notesSheetReach',
  'landmarksTreble',
  'landmarksBass',
  'browseLook',
  'ownOrder',
  'sendReports',
]

/** Puts every setting on the Settings page back to its default; the
 * profile name, the learner's landmarks and Help improve Musical Sight stay. */
export function resetSettings(preferences: Preferences) {
  for (const key of Object.keys(DEFAULT_PREFERENCES) as PreferenceKey[])
    if (!NOT_SETTINGS.includes(key))
      preferences.set(key, DEFAULT_PREFERENCES[key])
}

/** The learner changes the profile's name. */
export function renameProfile(
  preferences: Preferences,
  name: string,
  now = new Date(),
) {
  preferences.set('profileName', name)
  preferences.set('profileNameAt', now.toISOString())
}

/** The avatar's letters: "AS" for "Akash Singh", "AK" for "Akash" (as in
 * Penpot); empty without a name. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return ''
  const letters =
    words.length > 1
      ? [[...words[0]!][0], [...words[words.length - 1]!][0]]
      : [...words[0]!].slice(0, 2)
  return letters.join('').toUpperCase()
}
