import { describe, expect, it } from 'vitest'
import {
  completedSteps,
  firstSteps,
  longestStreak,
  newCollection,
  type DrillResult,
  type Kept,
  type Piece,
  type PracticeRecord,
} from '../src'

const none: Kept = {
  pieces: [],
  records: [],
  results: [],
  collections: [],
  settings: false,
}
const piece = (
  id: string,
  stage: Piece['stage'] = 'backlog',
  source: Piece['source'] = 'file',
) => ({ id, stage, source }) as Piece
const played = (playedMs: Record<string, number>) =>
  ({ playedMs }) as PracticeRecord
const round = (minutes: number, correct = 1, mode?: 'cards') =>
  ({
    startedAt: '2026-12-01T12:00:00.000Z',
    finishedAt: new Date(Date.UTC(2026, 11, 1, 12, minutes)).toISOString(),
    asked: 2,
    correct,
    ...(mode && { mode }),
  }) as DrillResult
const done = (kept: Partial<Kept>, before?: string[]) =>
  firstSteps({ ...none, ...kept }, before)
    .flatMap((g) => [...g.basics, ...g.optional])
    .filter((s) => s.done)
    .map((s) => s.id)

describe('first steps', () => {
  it('start with none done', () => {
    expect(done({})).toEqual([])
  })

  it('are done by what the app keeps', () => {
    expect(done({ pieces: [piece('a')] })).toEqual(['import'])
    expect(done({ pieces: [piece('a', 'done')] })).toEqual([
      'import',
      'learning',
      'finish',
    ])
    expect(done({ results: [round(6), round(5)] })).toEqual([
      'exercise',
      'exercise-10',
    ])
    expect(done({ results: [round(1, 2)] })).toContain('all-right')
    // a deck of flash cards is exercise, but has no score
    expect(done({ results: [round(1, 2, 'cards')] })).toEqual(['exercise'])
  })

  it('count only scores still in the Library as a collection’s', () => {
    const collections = [newCollection('Exam', ['a', 'gone'])]
    expect(done({ collections })).toEqual(['collection'])
    const groups = firstSteps({ ...none, collections, pieces: [piece('a')] })
    expect(groups[2]!.optional[0]!.count).toEqual({ now: 1, of: 5 })
  })

  it('add minutes up over the days, whole ones, and not past the goal', () => {
    const records = [played({ '2026-12-01': 400_000, '2026-12-05': 239_000 })]
    const [scores] = firstSteps({ ...none, records })
    expect(scores!.basics.slice(4).map((s) => [s.done, s.count])).toEqual([
      [true, { now: 10, of: 10, unit: 'min' }],
      [false, { now: 10, of: 30, unit: 'min' }],
      [false, { now: 10, of: 60, unit: 'min' }],
    ])
  })

  it('say what comes first, until it is there', () => {
    const waiting = (kept: Partial<Kept>, before?: string[]) =>
      firstSteps({ ...none, ...kept }, before)
        .flatMap((g) => [...g.basics, ...g.optional])
        .filter((s) => s.first)
        .map((s) => `${s.id}: ${s.first}`)
    const collections = [newCollection('Exam')]
    expect(waiting({})).toEqual([
      'play: Import a score first',
      'learning: Import a score first',
      'practise-10: Import a score first',
      'practise-30: Import a score first',
      'practise-60: Import a score first',
      'finish: Import a score first',
      'collect: Make a collection first',
      'five-scores: Make a collection first',
    ])
    expect(waiting({ pieces: [piece('a')], collections })).toEqual([])
    expect(waiting({ collections })).toContain('collect: Import a score first')
    // the score was deleted after it was imported and played
    expect(waiting({}, ['import', 'play'])[0]).toBe(
      'learning: Import a score first',
    )
  })

  it('are told once, several together, the last basic as all of them', () => {
    const groups = firstSteps({ ...none, pieces: [piece('a', 'done')] })
    const basics = groups.flatMap((g) => g.basics).map((s) => s.id)
    expect(completedSteps(groups, [])).toEqual({
      message: '3 steps done',
      group: 'scores',
    })
    expect(completedSteps(groups, ['import', 'learning'])?.message).toBe(
      'Done: Move a score to Done',
    )
    expect(completedSteps(groups, ['import', 'learning', 'finish'])).toBe(
      undefined,
    )
    const all = firstSteps(none, basics)
    expect(completedSteps(all, basics.slice(1))?.message).toMatch(/all the first steps/)
    expect(
      completedSteps(firstSteps(none, [...basics, 'week']), basics),
    ).toEqual({ message: 'Done: Practise 7 days in a row', group: 'exercises' })
  })

  it('tell a score of one’s own files from one of the shared library', () => {
    const from = (source: Piece['source']) =>
      done({ pieces: [piece('a', 'backlog', source)] })
    expect(from({ maestro: 9 })).toEqual(['import'])
    expect(
      from({ shared: 's', level: 1, style: 'Folk', updated: '2026-12-01' }),
    ).toEqual(['shared'])
    // written in the editor: neither, but it can be played
    expect(from('new')).toEqual([])
  })

  it('offer a MIDI keyboard only where there is MIDI, and never as a basic', () => {
    const midi = (kept: Partial<Kept>) =>
      firstSteps({ ...none, ...kept }).find((g) => g.id === 'midi')
    expect(midi({})).toBeUndefined()
    expect(midi({ midi: false })).toMatchObject({
      basics: [],
      optional: [{ label: 'Connect a MIDI keyboard', done: false }],
    })
    expect(done({ settings: true, midi: true })).toEqual(['settings', 'midi'])
  })

  it('offer to sign in only where there are accounts', () => {
    expect(firstSteps(none)).toHaveLength(4)
    const account = firstSteps({ ...none, signedIn: false })[4]!
    expect([account.basics, account.optional.map((s) => s.done)]).toEqual([
      [],
      [false],
    ])
    expect(done({ signedIn: true })).toEqual(['sign-in'])
  })

  it('stay done', () => {
    expect(done({}, ['import'])).toEqual(['import'])
  })

  it('know the longest run of days, over a month’s end too', () => {
    const records = [
      played({ '2026-11-29': 1, '2026-11-30': 1, '2026-12-01': 1 }),
      played({ '2026-12-03': 1, '2026-12-02': 0 }),
    ]
    expect(longestStreak([], records)).toBe(3)
    expect(longestStreak([], [])).toBe(0)
  })
})
