import { describe, expect, it } from 'vitest'
import { instrumentName, newPiece, pieceFacts, scoreCredits, scoreKeys, sharedFacts, type PracticeRecord } from '../src'

const now = new Date('2026-12-24T12:00:00')
const rows = (facts: { term: string; value: string }[]) =>
  Object.fromEntries(facts.filter((f) => f.value !== '–').map((f) => [f.term, f.value]))

it('lists all that is known of a piece', () => {
  const bare = newPiece({ title: 'A', composer: '', scoreHash: 'a', source: 'file', bars: '1' }, now)
  expect(rows(pieceFacts(bare, { now }))).toEqual({
    Title: 'A',
    Measures: '1', Stage: 'Backlog',
    From: 'A score file',
    Added: 'Today',
  })
  const record = {
    bar: '3', lastBar: '23', practisedAt: now.toISOString(),
    loop: { from: 1, to: 2, label: '2–3' }, playedMs: { '2026-12-24': 120_000, '2026-11-24': 600_000 },
  } as unknown as PracticeRecord
  const full = {
    ...bare,
    bars: '23',
    edits: 2,
    source: { shared: 'x', level: 1, style: 'Romantic', updated: '2027-01-03T12:00:00.000Z' },
    facts: { key: 'F major', keys: ['F major', 'D minor'], time: '3/4', arranger: 'Ann Lee', tempo: { bpm: 80, quarters: 1 } },
  }
  expect(rows(pieceFacts(full, { record, collections: ['Exam', 'Songs'], now, read: { words: 'Goethe', durationMs: 154_000 } }))).toEqual({
    Title: 'A', Words: 'Goethe', Duration: '2 min 34 s', Measures: '23', Key: 'F major, D minor', Time: '3/4', Tempo: '80 bpm', Arranger: 'Ann Lee',
    Level: 'Easy', Style: 'Romantic', Stage: 'Backlog', Reached: 'Measure 3 of 23',
    'Last practised': 'Today, 12:00', 'Time practised': '2 min in the last 14 days', 'By day': 'Today 2 min', 'Last loop': 'Measures 2–3',
    Collections: 'Exam, Songs', From: 'Shared', Updated: '3 January 2027', Added: 'Today', 'Saved edits': '2',
  })
})

it('lists what Shared knows of the picked score', () => {
  const version = { id: 'v', level: 0, bars: 8, from: 'lieder', hash: 'abc', updated: '2027-01-03T12:00:00.000Z' }
  const piece = { id: 'p', title: 'A', composer: 'B', style: 'Art song', versions: [version] }
  expect(rows(sharedFacts(piece, version, { arranger: 'Ann Lee', keys: ['D♭ major'], durationMs: null }))).toEqual({
    Title: 'A', Composer: 'B', Arranger: 'Ann Lee', Key: 'D♭ major', Duration: '…', Measures: '8', Level: 'Beginner', Style: 'Art song',
    From: 'OpenScore Lieder Corpus', Updated: '3 January 2027', Rights: 'CC0',
  })
  // the same rows in the same order as a piece of the learner's
  const own = newPiece({ title: 'A', composer: '', scoreHash: 'a', source: 'file', bars: '1' }, now)
  const terms = (facts: { term: string }[]) => facts.map((f) => f.term)
  expect(terms(sharedFacts(piece, version))).toEqual(terms(pieceFacts(own)))
  expect(pieceFacts(own)).toContainEqual({ term: 'Composer', value: '–' })
})

it('reads who and what a score names', () => {
  expect(
    scoreCredits(
      `<creator type="lyricist">Heine &amp; Co</creator><creator type="composer">X</creator><rights>CC0
</rights><part-name>Singstimme
Voice</part-name><part-name>Piano</part-name><part-name>Piano</part-name><part-name></part-name>`,
    ),
  ).toEqual({ words: 'Heine & Co', translation: undefined, instruments: 'Voice, Piano', rights: 'CC0' })
})

it('names instruments in English', () => {
  const said = {
    'Singstimme\n\n     Voice': 'Voice', 'CHANT.': 'Voice', Klavier: 'Piano', 鋼琴: 'Piano',
    Фортепиано: 'Piano', 'PIANO.': 'Piano', 'Piano\n(or Harp)': 'Piano', 'Singstimme\n(Voice)': 'Voice',
    'Tenore II': 'Tenor II', 'Clarinet in C': 'Clarinet in C', '1er Dessus\nVoice 1': 'Voice 1',
    '2nd Bass': 'Bass 2', 'Piano, upper': 'Piano', Guitarre: 'Guitar', Mignon: 'Mignon',
  }
  for (const [name, english] of Object.entries(said)) expect(instrumentName(name)).toBe(english)
  for (const name of ['MusicXML Part', 'P1', '16', 'I.', 'lh', '']) expect(instrumentName(name)).toBeUndefined()
})

describe('scoreKeys', () => {
  const note = (step: string, octave: number, alter = 0) =>
    `<note><pitch><step>${step}</step><alter>${alter}</alter><octave>${octave}</octave></pitch><duration>4</duration></note>`
  const key = (fifths: number, mode = '') =>
    `<attributes><divisions>4</divisions><key><fifths>${fifths}</fifths>${mode && `<mode>${mode}</mode>`}</key></attributes>`
  const bar = (inside: string) => `<measure number="1">${inside}</measure>`
  const aMinor = note('A', 3) + note('C', 4) + note('E', 4) + note('G', 4, 1) + note('A', 2)
  const cMajor = note('C', 4) + note('E', 4) + note('G', 4) + note('C', 3)
  const part = (...bars: string[]) => `<part id="P1">${bars.map(bar).join('')}</part>`

  it('tells major from minor by the notes, once for each key', () => {
    expect(scoreKeys(part(key(0) + aMinor, aMinor, key(3) + note('A', 3) + note('C', 4, 1) + note('A', 2), key(0) + aMinor))).toEqual([
      'A minor', 'A major',
    ])
    expect(scoreKeys(part(key(0) + cMajor))).toEqual(['C major'])
  })
  it('believes a mode the score states', () => {
    expect(scoreKeys(part(key(0, 'major') + aMinor))).toEqual(['C major'])
  })
  it('leaves out transposing parts, repeated signatures and signatures with no notes', () => {
    const clarinet = '<part id="P2">' + bar(`<transpose/>${key(2)}${note('D', 5)}`) + '</part>'
    expect(scoreKeys(part(key(0) + cMajor, key(0) + cMajor, key(5)) + clarinet)).toEqual(['C major'])
    expect(scoreKeys('<score-partwise/>')).toEqual([])
  })
})
