// Everything the palettes hold (DESIGN.md, Score editor › Palettes), in one
// catalog that the Palettes tab and Find a symbol both read: each symbol's
// name, its kind ("Line · hairpin"), the palette sections it is in, its key
// if it has one, the Bravura sample its tile draws, what it applies to,
// and the edit that adds it.
//
// What it applies to: a note (the caret's note, or every note of the
// selected range), a range (a line over the selection, or over the caret's
// measure), or a measure (the selection's first, or the caret's).

import { measureTicks } from './caret'
import {
  addGrace,
  addLine,
  addPickup,
  addSign,
  addText,
  insertMeasures,
  parseChord,
  setBarline,
  setChordSymbol,
  setClef,
  setEnding,
  setKey,
  setLyric,
  setTempo,
  setTime,
  targetAt,
  targetRange,
  toggleBreak,
  toggleNoteMark,
  toTriplet,
  type Clef,
  type NoteMark,
  type Target,
} from './marks'
import { partStaves, type EditScore } from './model'
import type { EditResult } from './ops'
import { addSlur, setDynamic, setHairpin, transposeRange, type Range } from './range'

export const SECTIONS = [
  'Dynamics',
  'Articulations',
  'Clefs',
  'Key signatures',
  'Time signatures',
  'Lines',
  'Repeats & endings',
  'Ornaments',
  'Tuplets',
  'Grace notes',
  'Fingering',
  'Tempo & text',
  'Chord symbols',
  'Lyrics',
  'Layout',
] as const
export type Section = (typeof SECTIONS)[number]

export type Applies = 'note' | 'range' | 'measure'

/** What a symbol's tile draws: a SMuFL glyph of Bravura (by its SMuFL
 * name), a line, words, a key signature, a time signature, or a layout
 * mark. */
export type Sample =
  | { glyph: string }
  | { line: 'crescendo' | 'diminuendo' | 'slur' }
  | { text: string; bold?: boolean }
  | { key: number }
  | { time: string }
  | { layout: 'line' | 'page' }

export interface ScoreSymbol {
  id: string
  name: string
  kind: string
  /** the palette sections it is in, its home first; none for actions and
   * what Find makes from what was typed */
  sections: Section[]
  /** the key that adds it, shown as its chip */
  key?: string
  sample: Sample
  applies: Applies
  /** other words Find knows it by ("diminuendo", "2 sharps") */
  words?: string
  /** a symbol that needs words typed (a lyric, a chord name): what Find
   * starts the query with ("Lyric ") instead of adding it */
  typed?: string
  /** adds it where the target points */
  apply?: (score: EditScore, target: Target) => EditResult
}

// --- the edits behind the symbols

const scoreOnly =
  (change: (s: EditScore, t: Target) => EditScore) =>
  (s: EditScore, t: Target): EditResult => ({ score: change(s, t), caret: t.caret })

/** The range a note mark on the caret's note would cover, for a mark at a
 * tick: the caret's measure from its note. */
const atTick = (t: Target): Range & { tick: number } => {
  const at = targetAt(t)
  return {
    part: at.part,
    from: at.measure,
    to: at.measure,
    staves: [at.staff],
    tick: at.tick,
  }
}

const noteMark = (mark: NoteMark) => scoreOnly((s, t) => toggleNoteMark(s, t, mark))
const firstMeasure = (t: Target) => targetRange(t).from
const lastMeasure = (t: Target) => targetRange(t).to

// --- the catalog

const DYNAMICS: [string, string, string][] = [
  ['ppp', 'dynamicPPP', 'pianississimo'],
  ['pp', 'dynamicPP', 'pianissimo'],
  ['p', 'dynamicPiano', 'piano soft'],
  ['mp', 'dynamicMP', 'mezzo-piano'],
  ['mf', 'dynamicMF', 'mezzo-forte'],
  ['f', 'dynamicForte', 'forte loud'],
  ['ff', 'dynamicFF', 'fortissimo'],
  ['fff', 'dynamicFFF', 'fortississimo'],
  ['sfz', 'dynamicSforzato', 'sforzato accent'],
  ['fp', 'dynamicFortePiano', 'fortepiano'],
]

const ARTICULATIONS: [string, string, string, string, string?][] = [
  ['accent', 'Accent', 'articAccentAbove', 'articulations'],
  ['staccato', 'Staccato', 'articStaccatoAbove', 'articulations'],
  ['tenuto', 'Tenuto', 'articTenutoAbove', 'articulations'],
  ['strong-accent', 'Marcato', 'articMarcatoAbove', 'articulations', 'strong accent'],
  ['staccatissimo', 'Staccatissimo', 'articStaccatissimoAbove', 'articulations'],
  ['fermata', 'Fermata', 'fermataAbove', '', 'pause hold'],
]

const CLEFS: [string, string, Clef][] = [
  ['Treble clef', 'gClef', { sign: 'G', line: 2 }],
  ['Bass clef', 'fClef', { sign: 'F', line: 4 }],
  ['Alto clef', 'cClef', { sign: 'C', line: 3 }],
  ['Tenor clef', 'cClef', { sign: 'C', line: 4 }],
  ['Treble clef 8vb', 'gClef8vb', { sign: 'G', line: 2, octaveChange: -1 }],
]

const MAJORS = ['C♭', 'G♭', 'D♭', 'A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯']
const MINORS = ['A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯', 'G♯', 'D♯', 'A♯']
const plain = (name: string) => name.replace('♭', 'b').replace('♯', '#')
const spoken = (name: string) =>
  name.replace('♭', ' flat').replace('♯', ' sharp')

/** A key's name and how many sharps or flats it has. */
export function keyName(fifths: number) {
  const major = MAJORS[fifths + 7]!
  const minor = MINORS[fifths + 7]!
  const n = Math.abs(fifths)
  const count =
    n === 0 ? 'no sharps or flats' : `${n} ${fifths > 0 ? 'sharp' : 'flat'}${n > 1 ? 's' : ''}`
  return { major: `${major} major`, minor: `${minor} minor`, count }
}

export const TIMES = ['2/4', '3/4', '4/4', '5/4', '2/2', '3/8', '6/8', '9/8', '12/8']

const timeSymbol = (time: string): ScoreSymbol => {
  const [beats, beatType] = time.split('/').map(Number) as [number, number]
  return {
    id: `time-${time}`,
    name: time,
    kind: 'Time signature',
    sections: TIMES.includes(time) ? ['Time signatures'] : [],
    sample: { time },
    applies: 'measure',
    words: time === '4/4' ? 'common time' : time === '2/2' ? 'cut time alla breve' : '',
    apply: scoreOnly((s, t) => setTime(s, firstMeasure(t), beats, beatType)),
  }
}

const TEMPOS: [string, number][] = [
  ['Largo', 50],
  ['Adagio', 70],
  ['Andante', 92],
  ['Moderato', 108],
  ['Allegro', 132],
  ['Presto', 180],
]

const tempoSymbol = (bpm: number): ScoreSymbol => ({
  id: `tempo-${bpm}`,
  name: `♩ = ${bpm}`,
  kind: 'Tempo · metronome mark',
  sections: [],
  sample: { text: `♩ = ${bpm}`, bold: true },
  applies: 'measure',
  apply: scoreOnly((s, t) => setTempo(s, { part: 0, measure: firstMeasure(t) }, bpm)),
})

const TEXTS: [string, string, 'above' | 'below'][] = [
  ['cresc.', 'Text · gradually louder', 'below'],
  ['dim.', 'Text · gradually softer', 'below'],
  ['rit.', 'Text · gradually slower', 'above'],
  ['a tempo', 'Text · back to the tempo', 'above'],
  ['dolce', 'Text · sweetly', 'below'],
]

const textSymbol = (words: string, kind = 'Text', placement: 'above' | 'below' = 'above'): ScoreSymbol => ({
  id: `text-${words}`,
  name: words,
  kind,
  sections: [],
  sample: { text: words, },
  applies: 'note',
  apply: scoreOnly((s, t) => addText(s, targetAt(t), words, placement)),
})

const CHORDS = ['C', 'Dm', 'Em', 'F', 'G', 'G7', 'Am', 'Bdim']

const chordSymbol = (name: string): ScoreSymbol => ({
  id: `chord-${name}`,
  name,
  kind: 'Chord symbol',
  sections: CHORDS.includes(name) ? ['Chord symbols'] : [],
  sample: { text: name, bold: true },
  applies: 'note',
  apply: (s, t) => ({ score: setChordSymbol(s, targetAt(t), name) ?? s, caret: t.caret }),
})

const lyricSymbol = (words: string): ScoreSymbol => ({
  id: `lyric-${words}`,
  name: words,
  kind: 'Lyric · under the note',
  sections: [],
  sample: { text: words },
  applies: 'note',
  apply: scoreOnly((s, t) => setLyric(s, t, words)),
})

/** Every staff of the target's part: transposing with nothing selected
 * moves the whole piece. */
const wholePiece = (s: EditScore, t: Target): Range =>
  t.range ?? {
    part: t.caret.part,
    from: 0,
    to: s.parts[t.caret.part]!.measures.length - 1,
    staves: Array.from({ length: partStaves(s.parts[t.caret.part]!) }, (_, i) => i + 1),
  }

const transpose = (
  name: string,
  by: 'semitone' | 'octave',
  dir: 1 | -1,
): ScoreSymbol => ({
  id: `transpose-${by}-${dir}`,
  name,
  kind: 'Action · the selection, or the whole piece',
  sections: [],
  sample: { glyph: dir > 0 ? 'arrowBlackUp' : 'arrowBlackDown' },
  applies: 'range',
  apply: scoreOnly((s, t) => transposeRange(s, wholePiece(s, t), by, dir)),
})

/** The catalog: every symbol the palettes hold, then the actions Find
 * offers. */
export const SYMBOLS: ScoreSymbol[] = [
  ...DYNAMICS.map(
    ([mark, glyph, words]): ScoreSymbol => ({
      id: `dynamic-${mark}`,
      name: mark,
      kind: 'Dynamic',
      sections: ['Dynamics'],
      sample: { glyph },
      applies: 'note',
      words,
      apply: scoreOnly((s, t) => {
        const at = atTick(t)
        return setDynamic(s, at, mark, at.tick)
      }),
    }),
  ),
  {
    id: 'hairpin-crescendo',
    name: 'Crescendo',
    kind: 'Line · hairpin',
    sections: ['Dynamics', 'Lines'],
    key: '<',
    sample: { line: 'crescendo' },
    applies: 'range',
    words: 'louder',
    apply: scoreOnly((s, t) => setHairpin(s, targetRange(t), 'crescendo')),
  },
  {
    id: 'hairpin-diminuendo',
    name: 'Decrescendo',
    kind: 'Line · hairpin',
    sections: ['Dynamics', 'Lines'],
    key: '>',
    sample: { line: 'diminuendo' },
    applies: 'range',
    words: 'diminuendo softer',
    apply: scoreOnly((s, t) => setHairpin(s, targetRange(t), 'diminuendo')),
  },
  ...ARTICULATIONS.map(
    ([name, label, glyph, group, words]): ScoreSymbol => ({
      id: `articulation-${name}`,
      name: label,
      kind: name === 'fermata' ? 'Articulation · fermata' : 'Articulation',
      sections: ['Articulations'],
      sample: { glyph },
      applies: 'note',
      ...(words && { words }),
      apply: noteMark(
        group
          ? { group: 'articulations', name }
          : { name, attrs: { type: 'upright' } },
      ),
    }),
  ),
  ...CLEFS.map(
    ([name, glyph, clef]): ScoreSymbol => ({
      id: `clef-${name}`,
      name,
      kind: 'Clef',
      sections: ['Clefs'],
      sample: { glyph },
      applies: 'measure',
      apply: scoreOnly((s, t) => {
        const r = targetRange(t)
        return r.staves.reduce((out, staff) => setClef(out, r.part, r.from, staff, clef), s)
      }),
    }),
  ),
  ...Array.from({ length: 15 }, (_, i): ScoreSymbol => {
    const fifths = i - 7
    const { major, minor, count } = keyName(fifths)
    return {
      id: `key-${fifths}`,
      name: major,
      kind: `Key signature · ${count}`,
      sections: ['Key signatures'],
      sample: { key: fifths },
      applies: 'measure',
      words: [minor, count, plain(major), plain(minor), spoken(major), spoken(minor)].join(' '),
      apply: scoreOnly((s, t) => setKey(s, firstMeasure(t), fifths)),
    }
  }),
  ...TIMES.map(timeSymbol),
  {
    id: 'line-slur',
    name: 'Slur',
    kind: 'Line · slur',
    sections: ['Lines'],
    key: 'S',
    sample: { line: 'slur' },
    applies: 'range',
    words: 'legato phrase',
    apply: scoreOnly((s, t) => addSlur(s, targetRange(t))),
  },
  {
    id: 'line-pedal',
    name: 'Pedal',
    kind: 'Line · sustain pedal',
    sections: ['Lines'],
    sample: { glyph: 'keyboardPedalPed' },
    applies: 'range',
    words: 'ped damper',
    apply: scoreOnly((s, t) => addLine(s, targetRange(t), 'pedal')),
  },
  {
    id: 'line-8va',
    name: '8va',
    kind: 'Line · an octave higher',
    sections: ['Lines'],
    sample: { glyph: 'ottavaAlta' },
    applies: 'range',
    words: 'ottava octave',
    apply: scoreOnly((s, t) => addLine(s, targetRange(t), '8va')),
  },
  {
    id: 'line-8vb',
    name: '8vb',
    kind: 'Line · an octave lower',
    sections: ['Lines'],
    sample: { glyph: 'ottavaBassaVb' },
    applies: 'range',
    words: 'ottava bassa octave',
    apply: scoreOnly((s, t) => addLine(s, targetRange(t), '8vb')),
  },
  {
    id: 'repeat-start',
    name: 'Start repeat',
    kind: 'Repeat · barline',
    sections: ['Repeats & endings'],
    sample: { glyph: 'repeatLeft' },
    applies: 'measure',
    apply: scoreOnly((s, t) => setBarline(s, firstMeasure(t), 'start-repeat')),
  },
  {
    id: 'repeat-end',
    name: 'End repeat',
    kind: 'Repeat · barline',
    sections: ['Repeats & endings'],
    sample: { glyph: 'repeatRight' },
    applies: 'measure',
    apply: scoreOnly((s, t) => setBarline(s, lastMeasure(t), 'end-repeat')),
  },
  {
    id: 'ending-1',
    name: 'First ending',
    kind: 'Ending · 1.',
    sections: ['Repeats & endings'],
    sample: { text: '1.' },
    applies: 'range',
    words: 'volta 1st',
    apply: scoreOnly((s, t) => setEnding(s, firstMeasure(t), lastMeasure(t), 1)),
  },
  {
    id: 'ending-2',
    name: 'Second ending',
    kind: 'Ending · 2.',
    sections: ['Repeats & endings'],
    sample: { text: '2.' },
    applies: 'range',
    words: 'volta 2nd',
    apply: scoreOnly((s, t) => setEnding(s, firstMeasure(t), lastMeasure(t), 2)),
  },
  {
    id: 'barline-double',
    name: 'Double barline',
    kind: 'Barline',
    sections: ['Repeats & endings'],
    sample: { glyph: 'barlineDouble' },
    applies: 'measure',
    apply: scoreOnly((s, t) => setBarline(s, lastMeasure(t), 'double')),
  },
  {
    id: 'barline-final',
    name: 'Final barline',
    kind: 'Barline',
    sections: ['Repeats & endings'],
    sample: { glyph: 'barlineFinal' },
    applies: 'measure',
    words: 'end',
    apply: scoreOnly((s, t) => setBarline(s, lastMeasure(t), 'final')),
  },
  {
    id: 'sign-segno',
    name: 'Segno',
    kind: 'Repeat · sign',
    sections: ['Repeats & endings'],
    sample: { glyph: 'segno' },
    applies: 'measure',
    words: 'dal segno',
    apply: scoreOnly((s, t) => addSign(s, { part: 0, measure: firstMeasure(t) }, 'segno')),
  },
  {
    id: 'sign-coda',
    name: 'Coda',
    kind: 'Repeat · sign',
    sections: ['Repeats & endings'],
    sample: { glyph: 'coda' },
    applies: 'measure',
    apply: scoreOnly((s, t) => addSign(s, { part: 0, measure: firstMeasure(t) }, 'coda')),
  },
  ...(
    [
      ['D.C. al Fine', 'Repeat · from the start to Fine', { dacapo: 'yes' }],
      ['Fine', 'Repeat · where the piece ends', { fine: 'yes' }],
    ] as const
  ).map(
    ([words, kind, sound]): ScoreSymbol => ({
      id: `jump-${words}`,
      name: words,
      kind,
      sections: ['Repeats & endings'],
      sample: { text: words, },
      applies: 'measure',
      words: words === 'Fine' ? 'end' : 'da capo',
      apply: scoreOnly((s, t) => {
        const measure = lastMeasure(t)
        const tick = measureTicks(s, 0, measure)
        return addText(s, { part: 0, measure, tick, staff: 1 }, words, 'above', { ...sound })
      }),
    }),
  ),
  ...(
    [
      ['Trill', 'ornamentTrill', 'trill-mark', 'tr'],
      ['Mordent', 'ornamentMordent', 'mordent', ''],
      ['Inverted mordent', 'ornamentShortTrill', 'inverted-mordent', 'upper mordent'],
      ['Turn', 'ornamentTurn', 'turn', 'gruppetto'],
    ] as const
  ).map(
    ([name, glyph, mark, words]): ScoreSymbol => ({
      id: `ornament-${mark}`,
      name,
      kind: 'Ornament',
      sections: ['Ornaments'],
      sample: { glyph },
      applies: 'note',
      words,
      apply: noteMark({ group: 'ornaments', name: mark }),
    }),
  ),
  {
    id: 'ornament-arpeggio',
    name: 'Arpeggio',
    kind: 'Ornament · rolled chord',
    sections: ['Ornaments'],
    sample: { glyph: 'wiggleArpeggiatoUp' },
    applies: 'note',
    words: 'roll spread',
    apply: noteMark({ name: 'arpeggiate', everyNote: true }),
  },
  {
    id: 'tuplet-3',
    name: 'Triplet',
    kind: 'Tuplet · three in the time of two',
    sections: ['Tuplets'],
    sample: { glyph: 'tuplet3' },
    applies: 'note',
    words: 'tuplet 3',
    apply: (s, t) => toTriplet(s, t),
  },
  {
    id: 'grace-acciaccatura',
    name: 'Acciaccatura',
    kind: 'Grace note · crushed',
    sections: ['Grace notes'],
    sample: { glyph: 'graceNoteAcciaccaturaStemUp' },
    applies: 'note',
    words: 'grace slashed',
    apply: scoreOnly((s, t) => addGrace(s, t, true)),
  },
  {
    id: 'grace-appoggiatura',
    name: 'Appoggiatura',
    kind: 'Grace note · leaning',
    sections: ['Grace notes'],
    sample: { glyph: 'graceNoteAppoggiaturaStemUp' },
    applies: 'note',
    words: 'grace',
    apply: scoreOnly((s, t) => addGrace(s, t, false)),
  },
  ...[1, 2, 3, 4, 5].map(
    (n): ScoreSymbol => ({
      id: `fingering-${n}`,
      name: `Finger ${n}`,
      kind: 'Fingering',
      sections: ['Fingering'],
      sample: { glyph: `fingering${n}` },
      applies: 'note',
      words: `fingering ${n}`,
      apply: noteMark({ group: 'technical', name: 'fingering', text: String(n) }),
    }),
  ),
  ...TEMPOS.map(
    ([name, bpm]): ScoreSymbol => ({
      id: `tempo-${name}`,
      name,
      kind: `Tempo · ♩ = ${bpm}`,
      sections: ['Tempo & text'],
      sample: { text: name, bold: true },
      applies: 'measure',
      words: 'tempo',
      apply: scoreOnly((s, t) =>
        setTempo(s, { part: 0, measure: firstMeasure(t) }, bpm, name),
      ),
    }),
  ),
  {
    id: 'tempo-typed',
    name: 'Metronome mark',
    kind: 'Tempo · type the beats a minute',
    sections: ['Tempo & text'],
    sample: { text: '♩ =', bold: true },
    applies: 'measure',
    words: 'tempo bpm',
    typed: '♩ = ',
  },
  ...TEXTS.map(([words, kind, placement]) => ({
    ...textSymbol(words, kind, placement),
    sections: ['Tempo & text' as const],
  })),
  {
    id: 'text-typed',
    name: 'Text',
    kind: 'Text · type the words',
    sections: ['Tempo & text'],
    sample: { text: 'Abc', },
    applies: 'note',
    words: 'staff text expression words',
    typed: 'Text ',
  },
  ...CHORDS.map(chordSymbol),
  {
    id: 'chord-typed',
    name: 'Chord symbol',
    kind: 'Chord symbol · type its name',
    sections: ['Chord symbols'],
    sample: { text: 'C7', bold: true },
    applies: 'note',
    words: 'harmony',
    typed: 'Chord ',
  },
  {
    id: 'lyric-typed',
    name: 'Lyric',
    kind: 'Lyric · type the words',
    sections: ['Lyrics'],
    sample: { text: 'la' },
    applies: 'note',
    words: 'words verse',
    typed: 'Lyric ',
  },
  {
    id: 'layout-line',
    name: 'Line break',
    kind: 'Layout · a new line after the measure',
    sections: ['Layout'],
    sample: { layout: 'line' },
    applies: 'measure',
    words: 'system break',
    apply: scoreOnly((s, t) => breakAfter(s, lastMeasure(t), 'line')),
  },
  {
    id: 'layout-page',
    name: 'Page break',
    kind: 'Layout · a new page after the measure',
    sections: ['Layout'],
    sample: { layout: 'page' },
    applies: 'measure',
    apply: scoreOnly((s, t) => breakAfter(s, lastMeasure(t), 'page')),
  },
  // the actions Find offers
  {
    id: 'action-add-measures',
    name: 'Add measures',
    kind: 'Action · an empty measure after this one',
    sections: [],
    sample: { glyph: 'barlineSingle' },
    applies: 'measure',
    words: 'insert append bar',
    apply: (s, t) => insertMeasures(s, t.caret, lastMeasure(t)),
  },
  transpose('Transpose up a semitone', 'semitone', 1),
  transpose('Transpose down a semitone', 'semitone', -1),
  transpose('Transpose up an octave', 'octave', 1),
  transpose('Transpose down an octave', 'octave', -1),
  {
    id: 'action-pickup',
    name: 'Pickup measure',
    kind: 'Action · a one-beat measure before the first',
    sections: [],
    sample: { glyph: 'barlineDashed' },
    applies: 'measure',
    words: 'anacrusis upbeat',
    apply: (s, t) => addPickup(s, t.caret),
  },
]

// a break after a measure is one before the next; after the last there is
// nothing to break
function breakAfter(s: EditScore, measure: number, kind: 'line' | 'page') {
  return measure + 1 < s.parts[0]!.measures.length ? toggleBreak(s, measure + 1, kind) : s
}

/** The symbols of a palette section, in catalog order. */
export const inSection = (section: Section) =>
  SYMBOLS.filter((s) => s.sections.includes(section))

/** A symbol for what was typed into Find, when it reads as one: a time
 * signature ("7/8"), a tempo ("♩ = 90", "90 bpm"), a chord ("Am7",
 * "Chord F/C"), a lyric ("Lyric la") or text ("Text dolce"). */
export function typedSymbol(query: string): ScoreSymbol | undefined {
  const q = query.trim()
  const time = q.match(/^(\d{1,2})\s*\/\s*(1|2|4|8|16|32)$/)
  if (time && Number(time[1]) > 0) return timeSymbol(`${Number(time[1])}/${time[2]}`)
  const tempo =
    q.match(/^(?:♩|q|tempo)\s*=?\s*(\d{2,3})$/i) ?? q.match(/^(\d{2,3})\s*bpm$/i)
  if (tempo) {
    const bpm = Number(tempo[1])
    if (bpm >= 20 && bpm <= 400) return tempoSymbol(bpm)
  }
  const prefixed = q.match(/^(lyric|text|chord)\s+(.+)$/i)
  if (prefixed) {
    const [, kind, words] = prefixed as unknown as [string, string, string]
    const k = kind.toLowerCase()
    if (k === 'lyric') return lyricSymbol(words)
    if (k === 'text') return textSymbol(words)
    return chordNamed(words)
  }
  return chordNamed(q)
}

// a chord symbol for a chord name, if it is one
const chordNamed = (name: string) =>
  parseChord(name) ? chordSymbol(name.trim()) : undefined
