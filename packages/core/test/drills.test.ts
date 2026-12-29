import { describe, expect, it } from 'vitest'
import {
  DRILLS,
  MISS_WEIGHT,
  chordName,
  chordNotes,
  drillItems,
  isRight,
  itemTallies,
  itemsToRevisit,
  keyAccidentals,
  majorKey,
  midiAnswer,
  missInsight,
  missWeights,
  missedItems,
  newDrillResult,
  notesMei,
  keySignatureMei,
  chordMei,
  playedLabel,
  question,
  revisitLine,
  seededRandom,
  staffPlace,
  startRound,
  weakestDrill,
  type DrillId,
  type DrillResult,
} from '../src'

describe('drill items', () => {
  it('keeps each clef in its range, ledger lines included', () => {
    expect(drillItems('notes-treble')).toEqual([
      'C4',
      'D4',
      'E4',
      'F4',
      'G4',
      'A4',
      'B4',
      'C5',
      'D5',
      'E5',
      'F5',
      'G5',
      'A5',
      'B5',
      'C6',
    ])
    expect(drillItems('notes-bass')[0]).toBe('E2')
    expect(drillItems('notes-bass').at(-1)).toBe('C4')
    const mixed = drillItems('notes-mixed')
    expect(mixed[0]).toBe('E2')
    expect(mixed.at(-1)).toBe('C6')
    expect(new Set(mixed).size).toBe(mixed.length)
  })

  it('splits key signatures into sharps, flats and all fifteen', () => {
    expect(drillItems('keys-sharps')).toEqual([
      'G',
      'D',
      'A',
      'E',
      'B',
      'F#',
      'C#',
    ])
    expect(drillItems('keys-flats')).toEqual([
      'F',
      'Bb',
      'Eb',
      'Ab',
      'Db',
      'Gb',
      'Cb',
    ])
    expect(drillItems('keys-mixed')).toHaveLength(15)
  })

  it('has a major and a minor triad on every root', () => {
    expect(drillItems('chords-triads')).toHaveLength(24)
  })

  it('reaches every item of every drill in a long round', () => {
    for (const d of DRILLS) {
      const round = startRound(d.id, {
        length: 400,
        random: seededRandom(7),
      })
      const asked = new Set(round.ahead(400).map((q) => q.item))
      expect([...asked].sort()).toEqual([...drillItems(d.id)].sort())
    }
  })

  it('always offers the right answer among the choices', () => {
    const random = seededRandom(3)
    for (const d of DRILLS)
      for (const item of drillItems(d.id)) {
        const q = question(d.id, item, random)
        const right = q.choices.filter((c) => isRight(d.id, item, c))
        expect(right).toHaveLength(1)
        expect(new Set(q.choices).size).toBe(q.choices.length)
        expect(q.choices).toHaveLength(d.kind === 'notes' ? 7 : 4)
      }
  })
})

describe('answers', () => {
  it('takes a note by its letter or any key with that letter', () => {
    expect(isRight('notes-bass', 'E2', 'E')).toBe(true)
    expect(isRight('notes-bass', 'E2', 'E5')).toBe(true)
    expect(isRight('notes-bass', 'E2', 'F')).toBe(false)
    expect(isRight('notes-bass', 'F2', 'F#2')).toBe(false)
  })

  it('names MIDI keys with middle C as C4', () => {
    expect(midiAnswer(60)).toBe('C4')
    expect(midiAnswer(61)).toBe('C#4')
    expect(midiAnswer(40)).toBe('E2')
  })
})

describe('music', () => {
  it('says where a note sits on its staff', () => {
    expect(staffPlace('A2', 'bass')).toBe('first space')
    expect(staffPlace('G2', 'bass')).toBe('first line')
    expect(staffPlace('E2', 'bass')).toBe('first ledger line below')
    expect(staffPlace('F2', 'bass')).toBe('below the staff')
    expect(staffPlace('C4', 'treble')).toBe('first ledger line below')
    expect(staffPlace('F5', 'treble')).toBe('fifth line')
    expect(staffPlace('B5', 'treble')).toBe('above the first ledger line')
    expect(staffPlace('C6', 'treble')).toBe('second ledger line above')
  })

  it('spells triads by letter', () => {
    expect(chordNotes('A:major')).toEqual(['A4', 'C#5', 'E5'])
    expect(chordNotes('Eb:minor')).toEqual(['Eb4', 'Gb4', 'Bb4'])
    expect(chordNotes('G#:minor')).toEqual(['G#4', 'B4', 'D#5'])
    expect(chordName('C#:minor')).toBe('C♯ minor')
  })

  it('lists a key signature in written order', () => {
    expect(keyAccidentals(majorKey('E'))).toBe('F♯ C♯ G♯ D♯')
    expect(keyAccidentals(majorKey('Eb'))).toBe('B♭ E♭ A♭')
  })

  it('writes drill staves as MEI', () => {
    const notes = notesMei('notes-mixed', [
      { item: 'E2', mark: 'right' },
      { item: 'G5', mark: 'current' },
    ])
    expect(notes).toContain(
      '<note xml:id="n1" type="current" dur="4" pname="g" oct="5"/>',
    )
    expect(notes).toContain('symbol="brace"')
    expect(keySignatureMei('Ab')).toContain('keysig="4f"')
    expect(chordMei('A:major')).toContain('pname="c" oct="5" accid="s"')
    expect(chordMei('C:major', { centred: true })).toContain(
      '<space dur="2"/><chord dur="1">',
    )
  })
})

describe('a round', () => {
  it('ends after its number of questions', () => {
    const round = startRound('keys-mixed', {
      length: 3,
      random: seededRandom(1),
    })
    round.answer(round.current()!.item, 900)
    round.answer('nothing', 900)
    expect(round.over()).toBe(false)
    round.answer(null, 8000)
    expect(round.over()).toBe(true)
    expect(round.current()).toBeUndefined()
    expect(round.correct()).toBe(1)
    expect(round.mistakes()).toBe(2)
  })

  it('looks ahead without changing what comes next', () => {
    const round = startRound('notes-bass', {
      random: seededRandom(4),
    })
    const ahead = round.ahead(5).map((q) => q.item)
    round.answer('C', 100)
    expect(round.ahead(4).map((q) => q.item)).toEqual(ahead.slice(1))
  })

  it('never asks the same item twice in a row', () => {
    const items = startRound('keys-sharps', {
      length: 200,
      random: seededRandom(5),
    })
      .ahead(200)
      .map((q) => q.item)
    items.slice(1).forEach((item, i) => expect(item).not.toBe(items[i]))
  })

  it('is the same round for the same seed', () => {
    const items = (seed: number) =>
      startRound('chords-triads', { random: seededRandom(seed) })
        .ahead(20)
        .map((q) => q.item + q.choices.join())
    expect(items(9)).toEqual(items(9))
    expect(items(9)).not.toEqual(items(10))
  })
})

function resultOf(
  id: DrillId,
  answers: [string, boolean][],
  finishedAt: string,
): DrillResult {
  const round = startRound(id, {
    length: answers.length,
    random: seededRandom(1),
  })
  return {
    ...newDrillResult(
      round,
      new Date(Date.parse(finishedAt) - 60_000),
      new Date(finishedAt),
    ),
    unfinished: undefined,
    asked: answers.length,
    correct: answers.filter(([, c]) => c).length,
    answers: answers.map(([item, correct]) => ({
      item,
      given: null,
      correct,
      ms: 1000,
    })),
  }
}

describe('spaced repetition', () => {
  const missed = resultOf(
    'notes-bass',
    [
      ['E2', false],
      ['A2', true],
    ],
    '2026-10-01T10:00:00Z',
  )

  it('weights a missed item until it is right three times in a row', () => {
    expect(missWeights([missed], 'notes-bass')).toEqual({ E2: MISS_WEIGHT })
    const twice = resultOf(
      'notes-bass',
      [
        ['E2', true],
        ['E2', true],
      ],
      '2026-10-02T10:00:00Z',
    )
    expect(itemsToRevisit([missed, twice], 'notes-bass')).toEqual(['E2'])
    const third = resultOf('notes-bass', [['E2', true]], '2026-10-03T10:00:00Z')
    expect(missWeights([missed, twice, third], 'notes-bass')).toEqual({})
    // a new miss restarts the count
    const again = resultOf(
      'notes-bass',
      [
        ['E2', true],
        ['E2', false],
        ['E2', true],
      ],
      '2026-10-03T10:00:00Z',
    )
    expect(itemsToRevisit([missed, twice, again], 'notes-bass')).toEqual(['E2'])
  })

  it("names this round's misses first in the revisit line", () => {
    const until = 'come up more often until you get each right 3 times in a row'
    const items = ['C6', 'G5', 'B4', 'F4', 'G4']
    expect(revisitLine('notes-treble', items, ['F4', 'G4'])).toBe(
      `F4, G4 and 3 more ${until}`,
    )
    expect(revisitLine('notes-treble', items)).toBe(
      `C6, G5, B4 and 2 more ${until}`,
    )
    expect(revisitLine('notes-treble', ['F4', 'G4'], ['G4'])).toBe(
      `G4 and 1 more ${until}`,
    )
    expect(revisitLine('notes-treble', ['F4', 'G4'])).toBe(`F4 and G4 ${until}`)
  })

  it('only reads results of the same drill', () => {
    expect(missWeights([missed], 'notes-treble')).toEqual({})
  })

  it('asks a weighted item more often, inside the full mix', () => {
    const count = (weights: Record<string, number>) =>
      startRound('notes-bass', {
        length: 2000,
        random: seededRandom(11),
        weights,
      })
        .ahead(2000)
        .filter((q) => q.item === 'E2').length
    const plain = count({})
    const weighted = count(missWeights([missed], 'notes-bass'))
    expect(weighted).toBeGreaterThan(plain * 2)
    const round = startRound('notes-bass', {
      length: 2000,
      random: seededRandom(11),
      weights: { E2: MISS_WEIGHT },
    })
    expect(new Set(round.ahead(2000).map((q) => q.item)).size).toBe(
      drillItems('notes-bass').length,
    )
  })
})

describe('results', () => {
  const answers: [string, boolean][] = [
    ['Ab', false],
    ['Ab', true],
    ['C#', false],
    ['G', true],
  ]

  it('tallies each item and lists the misses, most missed first', () => {
    const r = resultOf('keys-mixed', answers, '2026-10-01T10:00:00Z')
    expect(itemTallies(r.answers)).toEqual([
      { item: 'Ab', asked: 2, right: 1 },
      { item: 'C#', asked: 1, right: 0 },
      { item: 'G', asked: 1, right: 1 },
    ])
    expect(missedItems(r.answers).map((t) => t.item)).toEqual(['Ab', 'C#'])
  })

  it('finds the weakest drill from each drill’s last result', () => {
    const keys = resultOf('keys-mixed', answers, '2026-10-01T10:00:00Z')
    const bassOld = resultOf(
      'notes-bass',
      [['E2', false]],
      '2026-09-01T10:00:00Z',
    )
    const bassNew = resultOf(
      'notes-bass',
      [['E2', true]],
      '2026-10-02T10:00:00Z',
    )
    expect(weakestDrill([keys, bassOld, bassNew])?.drill).toBe('keys-mixed')
    expect(weakestDrill([])).toBeUndefined()
  })

  it('labels when a round was played', () => {
    const now = new Date(2026, 9, 24, 12)
    expect(playedLabel(new Date(2026, 9, 24, 9).toISOString(), now)).toBe(
      'Today',
    )
    expect(playedLabel(new Date(2026, 9, 23, 9).toISOString(), now)).toBe(
      'Yesterday',
    )
    expect(playedLabel(new Date(2026, 9, 21, 9).toISOString(), now)).toBe(
      '3 days ago',
    )
    expect(playedLabel(new Date(2026, 9, 14, 9).toISOString(), now)).toBe(
      'Last week',
    )
    expect(playedLabel(new Date(2026, 9, 2, 9).toISOString(), now)).toBe(
      '2 Oct',
    )
  })
})

describe('missInsight', () => {
  const at = '2026-10-24T10:00:00Z'
  it('names what every miss shares and some right answers do not', () => {
    // Ab (4 flats), C# (7 sharps), B (5 sharps) missed; G (1 sharp) right
    expect(
      missInsight(
        resultOf(
          'keys-mixed',
          [
            ['Ab', false],
            ['C#', false],
            ['B', false],
            ['B', true],
            ['G', true],
          ],
          at,
        ),
      ),
    ).toEqual(['All three misses had ', '4 or more accidentals'])
    expect(
      missInsight(
        resultOf(
          'chords-triads',
          [
            ['F:minor', false],
            ['C#:minor', false],
            ['C:major', true],
          ],
          at,
        ),
      ),
    ).toEqual(['Both misses were ', 'minor chords'])
    // bass clef: G2 first line and F2 below the staff
    expect(
      missInsight(
        resultOf(
          'notes-bass',
          [
            ['E2', false],
            ['C4', false],
            ['B2', true],
          ],
          at,
        ),
      ),
    ).toEqual(['Both misses were ', 'outside the staff'])
  })

  it('says nothing the data does not support', () => {
    // one miss
    expect(
      missInsight(resultOf('notes-bass', [['E2', false], ['B2', true]], at)),
    ).toBeUndefined()
    // nothing always right
    expect(
      missInsight(resultOf('notes-bass', [['E2', false], ['F2', false]], at)),
    ).toBeUndefined()
    // the right answers share the pattern too
    expect(
      missInsight(
        resultOf(
          'chords-triads',
          [
            ['F:minor', false],
            ['A:minor', false],
            ['D:minor', true],
          ],
          at,
        ),
      ),
    ).toBeUndefined()
    // misses on a line and in a space
    expect(
      missInsight(
        resultOf(
          'notes-bass',
          [
            ['G2', false],
            ['A2', false],
            ['E2', true],
          ],
          at,
        ),
      ),
    ).toBeUndefined()
  })
})
