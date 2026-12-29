// What the Settings page holds on every platform: its categories (Developer
// only in DEVELOPMENT_TOOLS builds) and every setting row's label, help line
// and option labels, the one list that the rows show and search reads. Each
// app keeps the rows its platform has.
import type { SearchableSetting } from './settings-search'

export type SettingsCategory =
  'drills' | 'sound' | 'midi' | 'appearance' | 'app' | 'about' | 'developer'

export const SETTINGS_CATEGORIES: { id: SettingsCategory; label: string }[] = [
  { id: 'drills', label: 'Practice & drills' },
  { id: 'sound', label: 'Sound' },
  { id: 'midi', label: 'MIDI keyboard' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'app', label: 'App' },
  { id: 'about', label: 'About' },
  { id: 'developer', label: 'Developer' },
]

export const WHITE_PAPER_LINE =
  'All notation stays black on white, like printed music.'
export const MATCH_THEME_LINE = 'Notation takes the dark theme’s colours.'

export const SETTINGS: SearchableSetting<SettingsCategory>[] = [
  {
    id: 'round-length',
    category: 'drills',
    label: 'Round length',
    help: 'Questions in each drill round.',
  },
  {
    id: 'weight-misses',
    category: 'drills',
    label: 'Ask my misses more often',
  },
  {
    id: 'own-pace',
    category: 'drills',
    label: 'Answer at your own pace',
    help: 'Note drills: no time limit, answer the next note right away.',
  },
  {
    id: 'travel',
    category: 'drills',
    label: 'Note travel time',
    help: 'How long a note takes to reach the answer line. Lower is harder.',
  },
  {
    id: 'get-ready',
    category: 'drills',
    label: 'Get ready after a pause',
    help: 'Falling notes: one empty measure with a countdown before playing on.',
  },
  {
    id: 'wait',
    category: 'drills',
    label: 'Wait between notes',
    help: 'Pause after each answer. 0 for none.',
  },
  {
    id: 'answer-time',
    category: 'drills',
    label: 'Time to answer',
    help: 'After this the question counts as missed.',
  },
  {
    id: 'note-sounds',
    category: 'drills',
    label: 'Note sounds',
    help: 'Hear the piano when you answer in an exercise or press notes on a sheet.',
  },
  {
    id: 'calibrate-sound',
    category: 'sound',
    label: 'Calibrate sound',
    help: 'Adjusts the delay between your sound device and the playhead in the sheet music.',
    keywords: ['delay', 'latency', 'bluetooth', 'wireless', 'sync', 'TV'],
  },
  {
    id: 'use-midi',
    category: 'midi',
    label: 'Use a MIDI keyboard',
    help: 'Play to answer exercises, to move through a score in Wait mode, and to add notes in the editor.',
  },
  {
    id: 'check-midi',
    category: 'midi',
    label: 'Check the connection',
    help: 'Play any key: the note shows here.',
  },
  {
    id: 'theme',
    category: 'appearance',
    label: 'Theme',
    help: 'System follows your device’s light or dark setting.',
    options: ['System', 'Light', 'Dark'],
  },
  {
    id: 'paper',
    category: 'appearance',
    label: 'Music in dark mode',
    help: WHITE_PAPER_LINE,
    options: ['White paper', 'Match theme'],
  },
  {
    id: 'bar-numbers',
    category: 'appearance',
    label: 'Measure numbers',
    help: 'At the start of each line, as printed music has them, or over every measure.',
    options: ['Each line', 'Every measure'],
    keywords: ['bar'],
  },
  {
    id: 'install',
    category: 'app',
    label: 'Install on this device',
    help: 'Opens from your dock or home screen, full screen.',
  },
  {
    id: 'offline',
    category: 'app',
    label: 'Works offline',
    help: 'The app and its piano open without internet.',
  },
  {
    id: 'stored',
    category: 'app',
    label: 'Scores on this device',
    help: 'Kept in this browser only. Clearing site data removes them.',
  },
  {
    id: 'tips',
    category: 'app',
    label: 'Tips and guides',
    help: 'Short help the first time you do something',
    keywords: ['help', 'hints'],
  },
  {
    id: 'tips-again',
    category: 'app',
    label: 'Show tips again',
    help: 'Tips you closed show once more.',
    keywords: ['help', 'hints', 'guides'],
  },
  // one row per Maestro the photo reader offers (Settings › App › AI models)
  ...[3, 4, 5, 6, 7, 8].map((n): SearchableSetting<SettingsCategory> => ({
    id: `maestro-${n}`,
    category: 'app',
    label: `Maestro ${n}`,
    keywords: ['AI model', 'music reader', 'photo', 'PDF', 'scans', 'download'],
  })),
  {
    id: 'reports',
    category: 'app',
    label: 'Help improve Musical Sight',
    help: 'Sends error reports and usage statistics.',
    keywords: ['privacy', 'analytics', 'tracking', 'opt out', 'send reports'],
  },
  {
    id: 'back-up',
    category: 'app',
    label: 'Back up',
    help: 'Your scores, collections, progress and settings in one file.',
    keywords: ['backup', 'save', 'export', 'copy'],
  },
  {
    id: 'restore',
    category: 'app',
    label: 'Restore',
    help: 'Adds what is in a backup to this device. Nothing is removed.',
    keywords: ['backup', 'import', 'move'],
  },
  {
    id: 'reset',
    category: 'app',
    label: 'Reset settings',
    help: 'Puts every setting on this page back to its default.',
  },
  {
    id: 'delete-all',
    category: 'app',
    label: 'Delete local data',
    help: 'Scores, collections, progress and settings, from this device.',
  },
  {
    // the app gives its number as the help line
    id: 'version',
    category: 'about',
    label: 'Version',
  },
  {
    id: 'update-log',
    category: 'about',
    label: 'Update log',
    help: 'What changed in each version',
    keywords: ['version', 'release notes', 'what’s new', 'changes'],
  },
  {
    id: 'updates',
    category: 'about',
    label: 'Updates',
    help: 'New versions of the app',
  },
  {
    id: 'privacy',
    category: 'about',
    label: 'Privacy',
    help: 'What stays on this device, and what doesn’t',
    keywords: ['data', 'gdpr', 'cookies', 'policy'],
  },
  {
    id: 'licences',
    category: 'about',
    label: 'Open-source licences',
    help: 'The parts this app is built with, and their licences',
    // the page adds every part's name
    keywords: ['license', 'open source', 'credits'],
  },
  {
    id: 'notice',
    category: 'about',
    label: 'A note from the developer',
    keywords: ['free', 'price', 'cost', 'paid', 'money', 'ads'],
  },
  {
    id: 'developer-pages',
    category: 'developer',
    label: 'Developer pages',
    help: 'UI kit, engine, photo reader and device view',
  },
]
