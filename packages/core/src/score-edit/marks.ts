// The marks the palettes and Find a symbol add beyond the selection bar's
// (DESIGN.md, Score editor › Palettes): marks on notes (articulations,
// ornaments, fingering, lyrics), tuplets and grace notes, things at a tick
// (text, tempo, chord symbols, segno and coda), lines over a range (pedal,
// 8va), and what belongs to measures (clefs, keys, times, barlines,
// endings, breaks, added measures, a pickup). Each is a pure function of
// the score, so it reaches undo, redo, the draft and Save as one patch.
//
// A mark goes where the editor points: a selected range, or the caret
// (its selected note, else the note it stands before).

import { eventAt, type Caret } from './caret'
import { barTicks, capacity, restEvents, timesOf, voiceTicks } from './fill'
import {
  TICKS,
  numberedFrom,
  partStaves,
  type Attributes,
  type EditClef,
  type EditMeasure,
  type EditScore,
  type Event,
  type Item,
  type Note,
  type NoteType,
  type Time,
  type Voice,
} from './model'
import {
  beamed,
  idMaker,
  keyIn,
  spelled,
  tidyRests,
  withMeasure,
  type EditResult,
} from './ops'
import { stepPitch } from './pitch'
import {
  eachMeasure,
  mapEvents,
  pitchedEvents,
  placed,
  staffOf,
  type Range,
} from './range'
import { el, elements, textOf, type XmlElement } from './xml'

/** Where a mark goes: the selected range, else the caret. */
export interface Target {
  caret: Caret
  range?: Range
}

/** The measure, tick and staff a mark at a tick goes to: the range's
 * start, or the caret's note. */
export function targetAt(t: Target) {
  const { caret, range } = t
  if (range)
    return { part: range.part, measure: range.from, tick: 0, staff: range.staves[0] ?? 1 }
  const sel = caret.selected
  return {
    part: caret.part,
    measure: sel?.measure ?? caret.measure,
    tick: sel?.tick ?? caret.tick,
    staff: caret.staff,
  }
}

/** The range a line or a measure mark covers: the selection, or the
 * caret's measure. */
export const targetRange = (t: Target): Range =>
  t.range ?? {
    part: t.caret.part,
    from: targetAt(t).measure,
    to: targetAt(t).measure,
    staves: [t.caret.staff],
  }

// the caret's note: the one selected, else the one it stands before
function caretEvent(score: EditScore, caret: Caret) {
  const at = targetAt({ caret })
  const found = eventAt(score, caret, at.measure, at.tick)
  return found && { ...found, measure: at.measure }
}

/** The target's notes (chords) changed: `change` gets each and returns it
 * as it should be, or a list of events in its place. */
function mapTarget(
  score: EditScore,
  t: Target,
  change: (e: Event, voice: Voice, measure: number) => Event | Event[],
): EditScore {
  if (t.range) {
    // a list is only returned for the caret's note (tuplets): a range keeps
    // one event per event
    return mapEvents(score, t.range, (e, v, m) => {
      const out = change(e, v, m)
      return Array.isArray(out) ? e : out
    })
  }
  const found = caretEvent(score, t.caret)
  if (!found || !found.event.notes.some((n) => n.pitch) || found.event.grace)
    return score
  const { caret } = t
  return withMeasure(score, caret.part, found.measure, (m) => {
    const voices = m.voices.map((voice) => {
      if (voice.events[found.index] !== found.event) return voice
      const out = change(found.event, voice, found.measure)
      const events = [...voice.events]
      events.splice(found.index, 1, ...(Array.isArray(out) ? out : [out]))
      return { ...voice, events }
    })
    return { ...m, voices }
  })
}

// --- marks on notes: articulations, fermatas, ornaments, fingering

/** A mark in a note's <notations>: in a group (<articulations>,
 * <ornaments>, <technical>) or on its own (<fermata>, <arpeggiate>). */
export interface NoteMark {
  group?: 'articulations' | 'ornaments' | 'technical'
  name: string
  text?: string
  attrs?: Record<string, string>
  /** on every note of a chord (an arpeggio), not just its first */
  everyNote?: boolean
}

const markEl = (mark: NoteMark) =>
  el(mark.name, mark.attrs ?? {}, mark.text ? [mark.text] : [])

function markIn(n: Note, mark: NoteMark): XmlElement | undefined {
  const holder = mark.group
    ? n.notations.find((x) => x.name === mark.group)
    : undefined
  const list = mark.group ? (holder ? elements(holder) : []) : n.notations
  return list.find(
    (x) => x.name === mark.name && (mark.text === undefined || textOf(x) === mark.text),
  )
}

// a note with the mark added (replacing another of its name, as a second
// fingering replaces the first) or taken off
function marked(n: Note, mark: NoteMark, on: boolean): Note {
  if (!mark.group) {
    const notations = n.notations.filter((x) => x.name !== mark.name)
    return { ...n, notations: on ? [...notations, markEl(mark)] : notations }
  }
  const old = n.notations.find((x) => x.name === mark.group)
  const kept = old ? elements(old).filter((x) => x.name !== mark.name) : []
  const next = on ? [...kept, markEl(mark)] : kept
  const notations = n.notations.filter((x) => x !== old)
  // the group goes where it was, or first
  const at = old ? n.notations.indexOf(old) : 0
  if (next.length) notations.splice(at, 0, el(mark.group, old?.attrs ?? {}, next))
  return { ...n, notations }
}

const carries = (e: Event, mark: NoteMark) => !!markIn(e.notes[0]!, mark)

/** Whether every note of the target has the mark. */
export function hasNoteMark(score: EditScore, t: Target, mark: NoteMark) {
  const events = t.range
    ? pitchedEvents(score, t.range).map((e) => e.event)
    : [caretEvent(score, t.caret)?.event].filter((e) => !!e)
  return events.length > 0 && events.every((e) => carries(e, mark))
}

/** A mark on every note (chord) of the target; when every one has it
 * already, it is taken off them all. */
export function toggleNoteMark(
  score: EditScore,
  t: Target,
  mark: NoteMark,
): EditScore {
  const on = !hasNoteMark(score, t, mark)
  return mapTarget(score, t, (e) => {
    if (carries(e, mark) === on) return e
    return {
      ...e,
      notes: e.notes.map((n, i) =>
        n.pitch && (i === 0 || mark.everyNote) ? marked(n, mark, on) : n,
      ),
    }
  })
}

// --- lyrics

/** The words sung on the target's notes (verse 1), in place of what is
 * there; empty words take it off. */
export function setLyric(score: EditScore, t: Target, words: string): EditScore {
  const text = words.trim()
  return mapTarget(score, t, (e) => {
    const others = e.lyrics.filter((l) => (l.attrs.number ?? '1') !== '1')
    const lyric = el('lyric', { number: '1' }, [
      el('syllabic', {}, ['single']),
      el('text', {}, [text]),
    ])
    return { ...e, lyrics: text ? [lyric, ...others] : others }
  })
}

// --- tuplets and grace notes

const SHORTER: Partial<Record<NoteType, NoteType>> = {
  whole: 'half',
  half: 'quarter',
  quarter: 'eighth',
  eighth: '16th',
  '16th': '32nd',
}

/** The caret's note as a triplet in its time: three notes of the next
 * shorter length, the first the note itself and the other two the same
 * pitches to move with ↑ ↓ (a rest gives three rests). Only a plain
 * undotted note or rest from a half to a 16th; a range is left alone. */
export function toTriplet(score: EditScore, t: Target): EditResult {
  if (t.range) return { score, caret: t.caret }
  const at = targetAt(t)
  const found = eventAt(score, t.caret, at.measure, at.tick)
  const e = found?.event
  const type = e?.length.type && SHORTER[e.length.type]
  if (!e || !type || e.length.dots || e.length.tuplet || e.grace || e.ticks % 3)
    return { score, caret: t.caret }
  const ids = idMaker(score)
  const length = { type, dots: 0, tuplet: { actual: 3, normal: 2 } }
  const ticks = e.ticks / 3
  const tied = (x: XmlElement) => x.name === 'tied' && x.attrs.type === 'start'
  const pieces: Event[] = [0, 1, 2].map((k) => ({
    ticks,
    length,
    notes: e.notes.map((n, i) => {
      const own =
        k === 0
          ? n.notations.filter((x) => !tied(x))
          : k === 2
            ? n.notations.filter(tied)
            : []
      const bracket =
        i === 0 && k !== 1
          ? [el('tuplet', { type: k === 0 ? 'start' : 'stop' })]
          : []
      return {
        ...n,
        id: k === 0 ? n.id : ids(n.pitch ? 'n' : 'r'),
        tieStop: k === 0 ? n.tieStop : undefined,
        tieStart: k === 2 ? n.tieStart : undefined,
        ...(n.rest && { rest: {} }),
        notations: [...own, ...bracket],
      }
    }),
    beams: [],
    lyrics: k === 0 ? e.lyrics : [],
    ...(k === 0 && e.stem && { stem: e.stem }),
  }))
  const s = withMeasure(score, t.caret.part, at.measure, (m) => {
    const voices = m.voices.map((voice) => {
      if (voice.events[found.index] !== e) return voice
      const events = [...voice.events]
      events.splice(found.index, 1, ...pieces)
      const time = timesOf(score.parts[t.caret.part]!)[at.measure]!
      return { ...voice, events: beamed(events, time) }
    })
    return { ...m, voices }
  })
  return {
    score: respellAt(s, t),
    caret: { ...t.caret, selected: { measure: at.measure, tick: at.tick } },
  }
}

/** A grace note (an eighth; slashed, an acciaccatura) before each of the
 * target's notes, a step of the scale above its top note. */
export function addGrace(score: EditScore, t: Target, slash: boolean): EditScore {
  const ids = idMaker(score)
  const part = score.parts[targetAt(t).part]!
  const add = (e: Event, voice: Voice, measure: number): Event[] => {
    const top = e.notes.filter((n) => n.pitch).at(-1)!
    const fifths = keyIn(part, measure, top.staff ?? voice.staff)
    const grace: Event = {
      ticks: 0,
      length: { type: 'eighth', dots: 0 },
      notes: [
        {
          id: ids('n'),
          pitch: stepPitch(top.pitch!, 1, fifths),
          notations: [],
          attrs: {},
          extra: [],
        },
      ],
      grace: slash ? { slash: 'yes' } : {},
      beams: [],
      lyrics: [],
    }
    return [grace, e]
  }
  if (!t.range) return respellAt(mapTarget(score, t, add), t)
  // a range: each pitched event gets its own, voice by voice
  return eachMeasure(score, t.range, (m, i) => {
    const voices = m.voices.map((voice) => {
      if (!t.range!.staves.includes(voice.staff)) return voice
      const events = voice.events.flatMap((e) =>
        !e.grace && e.notes.some((n) => n.pitch) ? add(e, voice, i) : [e],
      )
      return events.length === voice.events.length ? voice : { ...voice, events }
    })
    let out = { ...m, voices }
    for (let staff = 1; staff <= partStaves(part); staff++)
      out = spelled(out, staff, keyIn(part, i, staff))
    return out
  })
}

// the caret's measure with its accidentals set again
function respellAt(score: EditScore, t: Target): EditScore {
  const at = targetAt(t)
  const part = score.parts[at.part]!
  return withMeasure(score, at.part, at.measure, (m) => {
    let out = m
    for (let staff = 1; staff <= partStaves(part); staff++)
      out = spelled(out, staff, keyIn(part, at.measure, staff))
    return out
  })
}

// --- directions at a tick: text, tempo, segno and coda, chord symbols

export interface Placement {
  part: number
  measure: number
  tick: number
  staff: number
}

const directionEl = (
  staff: number,
  types: XmlElement[],
  placement: 'above' | 'below',
  sound?: Record<string, string>,
) =>
  el('direction', { placement }, [
    ...types.map((t) => el('direction-type', {}, [t])),
    el('staff', {}, [String(staff)]),
    ...(sound ? [el('sound', sound)] : []),
  ])

const typesOf = (item: Item) =>
  item.kind === 'placed' && item.el.name === 'direction'
    ? elements(item.el, 'direction-type').flatMap((d) => elements(d))
    : []

/** A direction at a place, in place of one there that `replaces` picks. */
function putDirection(
  score: EditScore,
  at: Placement,
  direction: XmlElement,
  replaces: (item: Item) => boolean = () => false,
): EditScore {
  return withMeasure(score, at.part, at.measure, (m) => {
    const kept = {
      ...m,
      items: m.items.filter(
        (i) =>
          !(i.kind === 'placed' && i.tick === at.tick && staffOf(i) === at.staff && replaces(i)),
      ),
    }
    return placed(kept, at.tick, direction)
  })
}

/** Words at a place: above the staff, or below it for an expression
 * (cresc., dolce); `sound` says what they do in playback (D.C., Fine). */
export function addText(
  score: EditScore,
  at: Placement,
  words: string,
  placement: 'above' | 'below' = 'above',
  sound?: Record<string, string>,
): EditScore {
  return putDirection(
    score,
    at,
    directionEl(at.staff, [el('words', {}, [words.trim()])], placement, sound),
  )
}

const isTempo = (item: Item) =>
  item.kind === 'placed' &&
  item.el.name === 'direction' &&
  (typesOf(item).some((t) => t.name === 'metronome') ||
    elements(item.el, 'sound').some((s) => s.attrs.tempo !== undefined))

/** A tempo at the start of a measure, over the top staff, in place of the
 * one there: a word ("Allegro"), a metronome mark (♩ = 90), or both. */
export function setTempo(
  score: EditScore,
  at: Omit<Placement, 'tick' | 'staff'>,
  bpm: number,
  words?: string,
  metronome = !words,
): EditScore {
  const types = [
    ...(words ? [el('words', { 'font-weight': 'bold' }, [words])] : []),
    ...(metronome
      ? [
          el('metronome', {}, [
            el('beat-unit', {}, ['quarter']),
            el('per-minute', {}, [String(bpm)]),
          ]),
        ]
      : []),
  ]
  return putDirection(
    score,
    { ...at, tick: 0, staff: 1 },
    directionEl(1, types, 'above', { tempo: String(bpm) }),
    isTempo,
  )
}

/** A segno or coda sign at the start of a measure, over the top staff. */
export function addSign(
  score: EditScore,
  at: Omit<Placement, 'tick' | 'staff'>,
  sign: 'segno' | 'coda',
): EditScore {
  return putDirection(
    score,
    { ...at, tick: 0, staff: 1 },
    directionEl(1, [el(sign)], 'above', { [sign]: sign }),
    (i) => typesOf(i).some((t) => t.name === sign),
  )
}

// chord kinds by the suffix written after the root
const KINDS: Record<string, string> = {
  '': 'major',
  m: 'minor',
  '7': 'dominant',
  maj7: 'major-seventh',
  m7: 'minor-seventh',
  dim: 'diminished',
  dim7: 'diminished-seventh',
  m7b5: 'half-diminished',
  aug: 'augmented',
  sus2: 'suspended-second',
  sus4: 'suspended-fourth',
  '6': 'major-sixth',
  m6: 'minor-sixth',
  '9': 'dominant-ninth',
}
const SUFFIXES = Object.keys(KINDS)
  .filter(Boolean)
  .sort((a, b) => b.length - a.length)
  .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
const CHORD = new RegExp(
  `^([A-G])([#b♯♭]?)(${SUFFIXES.join('|')})?(?:/([A-G])([#b♯♭]?))?$`,
)
const alterOf = (a: string) => (a === '#' || a === '♯' ? 1 : a === 'b' || a === '♭' ? -1 : 0)

/** A chord name ("Am7", "F#", "C/G") read, or undefined when it isn't
 * one. */
export function parseChord(name: string) {
  const m = name.trim().match(CHORD)
  if (!m) return undefined
  return {
    root: m[1]!,
    alter: alterOf(m[2]!),
    suffix: m[3] ?? '',
    kind: KINDS[m[3] ?? '']!,
    ...(m[4] && { bass: m[4], bassAlter: alterOf(m[5]!) }),
  }
}

/** A chord symbol at a place, over its staff, in place of one there;
 * undefined for a name that isn't a chord. */
export function setChordSymbol(
  score: EditScore,
  at: Placement,
  name: string,
): EditScore | undefined {
  const c = parseChord(name)
  if (!c) return undefined
  const step = (tag: string, s: string, alter: number) => [
    el(`${tag}-step`, {}, [s]),
    ...(alter ? [el(`${tag}-alter`, {}, [String(alter)])] : []),
  ]
  const harmony = el('harmony', {}, [
    el('root', {}, step('root', c.root, c.alter)),
    el('kind', { text: c.suffix }, [c.kind]),
    ...(c.bass ? [el('bass', {}, step('bass', c.bass, c.bassAlter ?? 0))] : []),
    el('staff', {}, [String(at.staff)]),
  ])
  return withMeasure(score, at.part, at.measure, (m) => {
    const kept = {
      ...m,
      items: m.items.filter(
        (i) =>
          !(
            i.kind === 'placed' &&
            i.el.name === 'harmony' &&
            i.tick === at.tick &&
            staffOf(i) === at.staff
          ),
      ),
    }
    return placed(kept, at.tick, harmony)
  })
}

// --- lines over a range: pedal and octave lines

export type LineKind = 'pedal' | '8va' | '8vb'

/** A pedal line or an octave line over the range on its first staff, from
 * the start of its first measure to the end of its last. */
export function addLine(score: EditScore, range: Range, kind: LineKind): EditScore {
  const staff = range.staves[0] ?? 1
  const part = score.parts[range.part]!
  const end = capacity(part.measures[range.to]!, timesOf(part)[range.to]!)
  const [start, stop, placement] =
    kind === 'pedal'
      ? [
          el('pedal', { type: 'start', line: 'yes' }),
          el('pedal', { type: 'stop', line: 'yes' }),
          'below' as const,
        ]
      : [
          el('octave-shift', { type: kind === '8va' ? 'down' : 'up', size: '8', number: '1' }),
          el('octave-shift', { type: 'stop', size: '8', number: '1' }),
          kind === '8va' ? ('above' as const) : ('below' as const),
        ]
  let s = withMeasure(score, range.part, range.from, (m) =>
    placed(m, 0, directionEl(staff, [start], placement)),
  )
  s = withMeasure(s, range.part, range.to, (m) =>
    placed(m, end, directionEl(staff, [stop], placement)),
  )
  return s
}

// --- what belongs to measures: clefs, keys, times

/** The measure with its tick-0 attributes changed (made when it has
 * none). */
function withAttributes(
  m: EditMeasure,
  change: (a: Attributes) => Attributes,
): EditMeasure {
  const at = m.items.findIndex((i) => i.kind === 'attributes' && i.tick === 0)
  const old: Attributes =
    at >= 0
      ? (m.items[at] as Attributes)
      : { kind: 'attributes', tick: 0, keys: [], times: [], clefs: [], other: [] }
  const items = [...m.items]
  if (at >= 0) items[at] = change(old)
  else items.unshift(change(old))
  return { ...m, items }
}

export interface Clef {
  sign: string
  line: number
  octaveChange?: number
}

/** A clef from the start of a measure on a staff. */
export function setClef(
  score: EditScore,
  part: number,
  measure: number,
  staff: number,
  clef: Clef,
): EditScore {
  const multi = partStaves(score.parts[part]!) > 1
  const next: EditClef = {
    sign: clef.sign,
    line: clef.line,
    ...(clef.octaveChange && { octaveChange: clef.octaveChange }),
    ...(multi && { number: staff }),
    attrs: {},
  }
  return withMeasure(score, part, measure, (m) =>
    withAttributes(m, (a) => ({
      ...a,
      clefs: [...a.clefs.filter((c) => (c.number ?? 1) !== staff), next].sort(
        (x, y) => (x.number ?? 1) - (y.number ?? 1),
      ),
    })),
  )
}

// the measures from `from` up to the next one that sets what `sets` looks
// for again
function until(measures: EditMeasure[], from: number, sets: (a: Attributes) => boolean) {
  let to = from
  while (
    to + 1 < measures.length &&
    !measures[to + 1]!.items.some((i) => i.kind === 'attributes' && i.tick === 0 && sets(i))
  )
    to++
  return to
}

/** A key signature from the start of a measure on every staff of every
 * part; the music keeps its pitches, its accidentals set again for the
 * new key up to the next key change. */
export function setKey(score: EditScore, measure: number, fifths: number): EditScore {
  let s = score
  score.parts.forEach((p, pi) => {
    s = withMeasure(s, pi, measure, (m) =>
      withAttributes(m, (a) => ({ ...a, keys: [{ fifths, attrs: {} }] })),
    )
    const part = s.parts[pi]!
    const to = until(part.measures, measure, (a) => a.keys.length > 0)
    for (let i = measure; i <= to; i++)
      s = withMeasure(s, pi, i, (m) => {
        let out = m
        for (let staff = 1; staff <= partStaves(part); staff++)
          out = spelled(out, staff, fifths)
        return out
      })
  })
  return s
}

/** A time signature from the start of a measure in every part. The
 * measures up to the next time change are refitted: their rests at the end
 * of each voice dropped, and rests added to fill the new bar.
 * shortcut: music longer than the new bar is left over-full rather than
 * written again across the barlines; rebar it once the editor can move
 * music between measures. */
export function setTime(
  score: EditScore,
  measure: number,
  beats: number,
  beatType: number,
): EditScore {
  const time: Time = { beats: String(beats), beatType: String(beatType), attrs: {} }
  const ids = idMaker(score)
  let s = score
  score.parts.forEach((p, pi) => {
    s = withMeasure(s, pi, measure, (m) =>
      withAttributes(m, (a) => ({ ...a, times: [time] })),
    )
    const to = until(s.parts[pi]!.measures, measure, (a) => a.times.length > 0)
    for (let i = measure; i <= to; i++)
      s = withMeasure(s, pi, i, (m) => refit(m, time, ids))
  })
  return s
}

const plainRest = (e: Event) =>
  e.notes.length === 1 && !!e.notes[0]!.rest && !e.grace && !e.notes[0]!.notations.length

function refit(m: EditMeasure, time: Time, ids: ReturnType<typeof idMaker>): EditMeasure {
  if (m.attrs.implicit === 'yes') return m
  const cap = barTicks(time)
  return {
    ...m,
    voices: m.voices.map((v) => {
      let end = v.events.length
      while (end > 0 && plainRest(v.events[end - 1]!)) end--
      const kept = v.events.slice(0, end)
      const length = voiceTicks(kept)
      if (length > cap) return v
      const events = [...kept, ...restEvents(time, length, cap, () => ids('r'))]
      return { ...v, events: beamed(tidyRests(events, time, cap, ids), time) }
    }),
  }
}

// --- barlines, repeats and endings

const BARLINE_ORDER = [
  'bar-style',
  'footnote',
  'level',
  'wavy-line',
  'segno',
  'coda',
  'fermata',
  'ending',
  'repeat',
]

/** A measure's barline at its left or right with some children set (in
 * place of ones of their names) and others dropped; an empty barline
 * goes. */
function withBarline(
  m: EditMeasure,
  location: 'left' | 'right',
  set: XmlElement[],
  drop: string[] = [],
): EditMeasure {
  const here = (b: XmlElement) =>
    (b.attrs.location ?? 'right') === location
  const old = m.barlines.find(here)
  const names = new Set([...set.map((x) => x.name), ...drop])
  const children = [
    ...(old ? elements(old).filter((x) => !names.has(x.name)) : []),
    ...set,
  ].sort((a, b) => BARLINE_ORDER.indexOf(a.name) - BARLINE_ORDER.indexOf(b.name))
  const others = m.barlines.filter((b) => b !== old)
  if (!children.length) return { ...m, barlines: others }
  const barline = el('barline', { location }, children)
  return {
    ...m,
    barlines: location === 'left' ? [barline, ...others] : [...others, barline],
  }
}

export type BarlineKind = 'start-repeat' | 'end-repeat' | 'double' | 'final'

/** A repeat sign or a barline at a measure, in every part: a start repeat
 * at its left, the others at its right. */
export function setBarline(score: EditScore, measure: number, kind: BarlineKind): EditScore {
  const style = (s: string) => el('bar-style', {}, [s])
  const change = (m: EditMeasure) =>
    kind === 'start-repeat'
      ? withBarline(m, 'left', [style('heavy-light'), el('repeat', { direction: 'forward' })])
      : kind === 'end-repeat'
        ? withBarline(m, 'right', [style('light-heavy'), el('repeat', { direction: 'backward' })])
        : withBarline(m, 'right', [style(kind === 'double' ? 'light-light' : 'light-heavy')], [
            'repeat',
          ])
  return {
    ...score,
    parts: score.parts.map((p) => ({
      ...p,
      measures: p.measures.map((m, i) => (i === measure ? change(m) : m)),
    })),
  }
}

/** A first or second ending (volta) over measures `from`–`to`, in every
 * part: the first closed at its end, the second left open. */
export function setEnding(score: EditScore, from: number, to: number, n: 1 | 2): EditScore {
  const number = String(n)
  return {
    ...score,
    parts: score.parts.map((p) => ({
      ...p,
      measures: p.measures.map((m, i) => {
        let out = m
        if (i === from)
          out = withBarline(out, 'left', [el('ending', { number, type: 'start' }, [`${n}.`])])
        if (i === to)
          out = withBarline(out, 'right', [
            el('ending', { number, type: n === 1 ? 'stop' : 'discontinue' }),
          ])
        return out
      }),
    })),
  }
}

// --- layout

/** A line or page break before a measure (in the first part, where
 * MusicXML keeps the layout); asked for again, it is taken off. */
export function toggleBreak(score: EditScore, measure: number, kind: 'line' | 'page'): EditScore {
  const name = kind === 'line' ? 'new-system' : 'new-page'
  return withMeasure(score, 0, measure, (m) => {
    const attrs = { ...m.print?.attrs }
    const on = attrs[name] !== 'yes'
    delete attrs['new-system']
    delete attrs['new-page']
    if (on) attrs[name] = 'yes'
    const children = m.print?.children ?? []
    const { print: _, ...rest } = m
    return Object.keys(attrs).length || children.length
      ? { ...rest, print: { name: 'print', attrs, children } }
      : rest
  })
}

// --- measures added

// an empty measure in a time, a bar rest on each staff
function emptyMeasure(
  staves: number,
  time: Time,
  id: string,
  ids: ReturnType<typeof idMaker>,
  ticks = barTicks(time),
): EditMeasure {
  return {
    id,
    attrs: {},
    barlines: [],
    items: [],
    voices: Array.from({ length: staves }, (_, s) => ({
      staff: s + 1,
      voice: String(s * 4 + 1),
      events: restEvents(time, 0, ticks, () => ids('r')),
    })),
  }
}

/** Empty measures put in after a measure, in every part (in the time in
 * force there); the measures after them are numbered on. */
export function insertMeasures(
  score: EditScore,
  caret: Caret,
  after: number,
  count = 1,
): EditResult {
  const ids = idMaker(score)
  const s: EditScore = {
    ...score,
    parts: score.parts.map((p, pi) => {
      const time = timesOf(p)[after]!
      const added = Array.from({ length: count }, () =>
        emptyMeasure(partStaves(p), time, ids(pi ? `p${pi + 1}m` : 'm'), ids),
      )
      const measures = [
        ...p.measures.slice(0, after + 1),
        ...added,
        ...p.measures.slice(after + 1),
      ]
      return { ...p, measures: numberedFrom(measures, after + 1) }
    }),
  }
  const { selected: _, ...at } = caret
  return { score: s, caret: { ...at, measure: after + 1, tick: 0 } }
}

/** A one-beat pickup measure put in before the first, in every part: the
 * key, time and clefs move to it, and the measures after it keep their
 * numbers. A piece that starts with a pickup is left alone. */
export function addPickup(score: EditScore, caret: Caret): EditResult {
  if (score.parts[0]!.measures[0]!.attrs.implicit === 'yes')
    return { score, caret }
  const ids = idMaker(score)
  const s: EditScore = {
    ...score,
    parts: score.parts.map((p, pi) => {
      const [first, ...rest] = p.measures
      const time = timesOf(p)[0]!
      const beat = (4 / Number(time.beatType)) * TICKS
      const moved = first!.items.filter((i) => i.kind === 'attributes' && i.tick === 0)
      const pickup: EditMeasure = {
        ...emptyMeasure(partStaves(p), time, ids(pi ? `p${pi + 1}m` : 'm'), ids, beat),
        attrs: { number: '0', implicit: 'yes' },
        items: moved,
        ...(first!.print && { print: first!.print }),
      }
      const { print: _, ...firstRest } = first!
      return {
        ...p,
        measures: [
          pickup,
          { ...firstRest, items: first!.items.filter((i) => !moved.includes(i)) },
          ...rest,
        ],
      }
    }),
  }
  return { score: s, caret: { ...caret, measure: 0, tick: 0, selected: undefined } }
}
