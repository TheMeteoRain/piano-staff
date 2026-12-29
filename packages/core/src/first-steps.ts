// First steps on Profile (FEATURES.md › First steps): what a learner does to
// get to know the app, worked out from what it keeps anyway. The basics are
// few; the optional steps are for the fun of it. A step once done stays done,
// also when its score is deleted or the days in a row end.
import { collectionPieces, type Collection } from './collection'
import { durationMs, scored, type DrillResult } from './drill-result'
import type { Piece } from './piece'
import type { Preferences } from './ports/preferences'
import { dayKey, playedDays, playedMsTotal, type PracticeRecord } from './practice-record'

export interface FirstStep {
  id: string
  label: string
  done: boolean
  /** how far a counted step is: "12 of 30 min" */
  count?: { now: number; of: number; unit?: 'min' }
  /** what has to be done before it can be: "Import a score first" */
  first?: string
}
export interface FirstStepGroup {
  id: 'scores' | 'exercises' | 'collections' | 'settings' | 'midi' | 'account'
  name: string
  basics: FirstStep[]
  optional: FirstStep[]
}
export interface Kept {
  pieces: Piece[]
  records: PracticeRecord[]
  results: DrillResult[]
  collections: Collection[]
  /** the learner went through the settings */
  settings: boolean
  /** a MIDI keyboard was connected; undefined where the device has no MIDI */
  midi?: boolean
  /** undefined where the app has no accounts */
  signedIn?: boolean
}

const MINUTES = [10, 30, 60]

/** The most days in a row with practice, whenever they were. */
export function longestStreak(
  results: DrillResult[],
  records: PracticeRecord[],
): number {
  const days = new Set([
    ...results.map((r) => dayKey(new Date(r.finishedAt))),
    ...records.flatMap((r) =>
      playedDays(r).map(({ day }) => day),
    ),
  ])
  let most = 0
  let run = 0
  let previous = NaN
  for (const day of [...days].sort()) {
    const at = Date.parse(day)
    run = at - previous === 86_400_000 ? run + 1 : 1
    most = Math.max(most, run)
    previous = at
  }
  return most
}

const sum = (all: number[]) => all.reduce((a, b) => a + b, 0)

/** Every step, done by what is `kept` or by `before`, the ids of the steps
 * done earlier. */
export function firstSteps(
  { pieces, records, results, collections, settings, midi, signedIn }: Kept,
  before: string[] = [],
): FirstStepGroup[] {
  const step = (id: string, label: string, done: boolean): FirstStep => ({
    id,
    label,
    done: done || before.includes(id),
  })
  const counted = (
    id: string,
    label: string,
    now: number,
    of: number,
    unit?: 'min',
  ): FirstStep => ({
    ...step(id, label, now >= of),
    count: { now: Math.min(now, of), of, ...(unit && { unit }) },
  })
  const minutes = (id: string, name: string, ms: number) =>
    MINUTES.map((of) =>
      counted(
        `${id}-${of}`,
        `${name} for ${of} minutes`,
        Math.floor(ms / 60_000),
        of,
        'min',
      ),
    )
  // a step already done needs nothing
  const after = (first: string | undefined, steps: FirstStep[]) =>
    steps.map((s) => (first && !s.done ? { ...s, first } : s))
  const needsScore = pieces.length ? undefined : 'Import a score first'
  const needsCollection = collections.length
    ? undefined
    : 'Make a collection first'
  const played = sum(records.map(playedMsTotal))
  const most = Math.max(
    0,
    ...collections.map((c) => collectionPieces(c, pieces).length),
  )
  return [
    {
      id: 'scores',
      name: 'Library',
      basics: [
        step(
          'import',
          'Import a score from your files',
          pieces.some(
            (p) =>
              p.source === 'file' ||
              (typeof p.source === 'object' && 'maestro' in p.source),
          ),
        ),
        step(
          'shared',
          'Import a score from the shared library',
          pieces.some((p) => typeof p.source === 'object' && 'shared' in p.source),
        ),
        ...after(needsScore, [
          step('play', 'Play a score', played > 0),
          step(
            'learning',
            'Move a score to Learning',
            pieces.some((p) => p.stage !== 'backlog'),
          ),
          ...minutes('practise', 'Practise', played),
        ]),
      ],
      optional: [
        ...after(needsScore, [
          step(
            'finish',
            'Move a score to Done',
            pieces.some((p) => p.stage === 'done'),
          ),
        ]),
        counted('ten-scores', 'Have 10 scores in the Library', pieces.length, 10),
      ],
    },
    {
      id: 'exercises',
      name: 'Exercises',
      basics: [
        step('exercise', 'Finish an exercise', results.some((r) => !r.unfinished)),
        ...minutes(
          'exercise',
          'Exercise',
          sum(results.map((r) => Math.max(0, durationMs(r)))),
        ),
      ],
      optional: [
        step(
          'all-right',
          'Get every answer right in a round',
          scored(results).some((r) => r.asked > 0 && r.correct === r.asked),
        ),
        counted(
          'week',
          'Practise 7 days in a row',
          longestStreak(results, records),
          7,
        ),
      ],
    },
    {
      id: 'collections',
      name: 'Collections',
      basics: [
        step('collection', 'Make a collection', collections.length > 0),
        ...after(needsCollection ?? needsScore, [
          step('collect', 'Add a score to a collection', most > 0),
        ]),
      ],
      optional: after(needsCollection ?? needsScore, [
        counted('five-scores', 'Have 5 scores in a collection', most, 5),
      ]),
    },
    {
      id: 'settings',
      name: 'Settings',
      basics: [step('settings', 'Go through the settings', settings)],
      optional: [],
    },
    ...(midi === undefined
      ? []
      : [
          {
            id: 'midi' as const,
            name: 'MIDI keyboard',
            basics: [],
            optional: [step('midi', 'Connect a MIDI keyboard', midi)],
          },
        ]),
    ...(signedIn === undefined
      ? []
      : [
          {
            id: 'account' as const,
            name: 'Account',
            basics: [],
            optional: [step('sign-in', 'Sign in', signedIn)],
          },
        ]),
  ]
}

export const firstStepsDone = (preferences: Preferences) =>
  preferences.get('firstStepsDone').split(',').filter(Boolean)

/** What to say of the steps completed since `before`: "Done: Play a score",
 * "3 steps done", or that the basics are all done; and the group of the first
 * of them. Nothing without one. */
export function completedSteps(
  groups: FirstStepGroup[],
  before: string[],
): { message: string; group: FirstStepGroup['id'] } | undefined {
  const basics = groups.flatMap((g) => g.basics)
  const fresh = [...basics, ...groups.flatMap((g) => g.optional)].filter(
    (s) => s.done && !before.includes(s.id),
  )
  if (!fresh.length) return undefined
  const group = groups.find((g) =>
    [...g.basics, ...g.optional].includes(fresh[0]!),
  )!.id
  if (basics.every((s) => s.done) && fresh.some((s) => basics.includes(s)))
    return { message: 'You’ve done all the first steps', group }
  const message =
    fresh.length === 1
      ? `Done: ${fresh[0]!.label}`
      : `${fresh.length} steps done`
  return { message, group }
}

/** Remembers the steps that are done, so they stay done. */
export function keepFirstSteps(
  preferences: Preferences,
  groups: FirstStepGroup[],
) {
  const done = groups
    .flatMap((g) => [...g.basics, ...g.optional])
    .filter((s) => s.done)
  preferences.set('firstStepsDone', done.map((s) => s.id).join(','))
}
