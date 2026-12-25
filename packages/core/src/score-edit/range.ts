// Edits on a selected range: whole measures of one staff or of several
// (DESIGN.md, Score editor › Selection). Each is a pure function of the
// score that returns the new score, so it reaches undo, redo, the draft and
// Save as one patch like every other edit. Marks are written as MusicXML
// has them: slurs and articulations in a note's <notations>, dynamics and
// hairpins as <direction>s at a tick of a measure.
//
// What a range carries (Clear, Copy, Paste): the notes with everything on
// them, and the marks attached to them that sit at a tick of the measure
// (dynamics, hairpins and other lines, chord symbols). Lines count only when
// they start and end inside the range; measure things (key, time, clef,
// tempo, repeats, breaks) are never carried.

import { voiceIndex, type Caret } from './caret'
import { barTicks, capacity, restEvents, timesOf, voiceTicks } from './fill'
import {
  partStaves,
  type EditMeasure,
  type EditScore,
  type Event,
  type Item,
  type Note,
  type Pitch,
  type Placed,
  type Voice,
} from './model'
import {
  appendMeasure,
  beamed,
  clefIn,
  ensureVoice,
  idMaker,
  keyIn,
  spelled,
  withMeasure,
  type EditResult,
  type Ids,
} from './ops'
import { midiOf, spellMidi, stepPitch } from './pitch'
import { child, el, elements, textOf, type XmlElement } from './xml'

/** Measures `from`–`to` (0-based, inclusive) of a part, on some of its
 * staves (1-based). */
export interface Range {
  part: number
  from: number
  to: number
  staves: number[]
}

/** The range a measure of a staff starts: that one measure. */
export const rangeAt = (caret: Caret): Range => ({
  part: caret.part,
  from: caret.measure,
  to: caret.measure,
  staves: [caret.staff],
})

// --- walking the range

const isPitched = (e: Event) => !e.grace && e.notes.some((n) => n.pitch)
const noteStaff = (n: Note, v: Voice) => n.staff ?? v.staff

/** The score with each measure of the range changed. */
export function eachMeasure(
  score: EditScore,
  range: Range,
  change: (m: EditMeasure, index: number) => EditMeasure,
): EditScore {
  let s = score
  for (let i = range.from; i <= range.to; i++)
    s = withMeasure(s, range.part, i, (m) => change(m, i))
  return s
}

/** The measure with its accidentals set again on every staff of a part,
 * after its pitches changed. */
function respelled(score: EditScore, range: Range, m: EditMeasure, i: number) {
  const part = score.parts[range.part]!
  let out = m
  for (let staff = 1; staff <= partStaves(part); staff++)
    out = spelled(out, staff, keyIn(part, i, staff))
  return out
}

/** The pitched events of the range's staves, each with its measure, voice
 * and index, in the order they are played (voice by voice per measure). */
export function pitchedEvents(score: EditScore, range: Range) {
  const out: { measure: number; voice: number; index: number; event: Event }[] = []
  const part = score.parts[range.part]!
  for (let m = range.from; m <= range.to; m++)
    part.measures[m]!.voices.forEach((voice, v) => {
      if (!range.staves.includes(voice.staff)) return
      voice.events.forEach((event, index) => {
        if (isPitched(event)) out.push({ measure: m, voice: v, index, event })
      })
    })
  return out
}

/** How many notes (chord members) the range holds. */
export const notesIn = (score: EditScore, range: Range) =>
  pitchedEvents(score, range).reduce(
    (n, e) => n + e.event.notes.filter((x) => x.pitch).length,
    0,
  )

/** The ids of the range's notes, drawn in the accent. */
export const rangeNoteIds = (score: EditScore, range: Range) =>
  pitchedEvents(score, range).flatMap((e) =>
    e.event.notes.filter((n) => n.pitch).map((n) => n.id),
  )

/** Events of the range's voices changed: `change` gets each pitched event
 * and returns it as it should be (the same object for no change). */
export function mapEvents(
  score: EditScore,
  range: Range,
  change: (e: Event, voice: Voice, measure: number) => Event,
): EditScore {
  return eachMeasure(score, range, (m, i) => {
    let touched = false
    const voices = m.voices.map((voice) => {
      if (!range.staves.includes(voice.staff)) return voice
      const events = voice.events.map((e) => {
        if (!isPitched(e)) return e
        const next = change(e, voice, i)
        if (next !== e) touched = true
        return next
      })
      return touched ? { ...voice, events } : voice
    })
    return touched ? { ...m, voices } : m
  })
}

// --- slurs

/** A slur over the range on each of its staves: from the first note of the
 * staff's first voice to its last. Needs two notes; one staff without two
 * is left alone. */
export function addSlur(score: EditScore, range: Range): EditScore {
  let s = score
  for (const staff of range.staves) {
    const one = { ...range, staves: [staff] }
    const firsts = pitchedEvents(s, one).filter((e) => {
      const m = s.parts[range.part]!.measures[e.measure]!
      return e.voice === voiceIndex(m, staff, 1)
    })
    if (firsts.length < 2) continue
    const ends = [firsts[0]!, firsts.at(-1)!]
    // shortcut: always slur number 1; nested slurs on one note need a free
    // number once the editor can make them
    ends.forEach((at, k) => {
      s = withMeasure(s, range.part, at.measure, (m) => {
        const voices = [...m.voices]
        const voice = voices[at.voice]!
        const events = [...voice.events]
        const event = events[at.index]!
        const [first, ...rest] = event.notes
        const slur = el('slur', {
          type: k === 0 ? 'start' : 'stop',
          number: '1',
          ...(k === 0 && { placement: staff === 1 ? 'above' : 'below' }),
        })
        events[at.index] = {
          ...event,
          notes: [{ ...first!, notations: [...first!.notations, slur] }, ...rest],
        }
        voices[at.voice] = { ...voice, events }
        return { ...m, voices }
      })
    })
  }
  return s
}

// --- dynamics and hairpins: directions under the range's first staff

export const DYNAMICS = ['pp', 'p', 'mp', 'mf', 'f', 'ff'] as const
export type Dynamic = (typeof DYNAMICS)[number]
export const HAIRPINS = ['crescendo', 'diminuendo'] as const
export type Hairpin = (typeof HAIRPINS)[number]

// the direction's one mark: its <dynamics> child's name, or its wedge
function directionMark(item: Placed): { dynamic?: string; wedge?: string } {
  if (item.el.name !== 'direction') return {}
  const type = child(item.el, 'direction-type')
  const dynamics = type && child(type, 'dynamics')
  const wedge = type && child(type, 'wedge')
  return {
    dynamic: dynamics && elements(dynamics)[0]?.name,
    wedge: wedge?.attrs.type,
  }
}
export const staffOf = (item: Placed) => Number(textOf(item.el, 'staff')) || 1

const direction = (staff: number, type: XmlElement) =>
  el('direction', { placement: 'below' }, [
    el('direction-type', {}, [type]),
    el('staff', {}, [String(staff)]),
  ])

/** The measure with a direction added at a tick, after the items at or
 * before it (so it is written in place). */
export function placed(m: EditMeasure, tick: number, item: XmlElement): EditMeasure {
  const at = m.items.findIndex((i) => i.tick > tick)
  const items = [...m.items]
  items.splice(at < 0 ? items.length : at, 0, { kind: 'placed', tick, el: item })
  return { ...m, items }
}

/** The dynamic at the start of the range's first measure, under its first
 * staff. */
export function dynamicAt(score: EditScore, range: Range): string | undefined {
  const m = score.parts[range.part]!.measures[range.from]!
  const staff = range.staves[0] ?? 1
  for (const item of m.items)
    if (item.kind === 'placed' && item.tick === 0 && staffOf(item) === staff) {
      const { dynamic } = directionMark(item)
      if (dynamic) return dynamic
    }
  return undefined
}

/** A dynamic at a tick of the range's first measure (its start unless
 * given), under its first staff, in place of the one there. */
export function setDynamic(
  score: EditScore,
  range: Range,
  mark: string,
  tick = 0,
): EditScore {
  const staff = range.staves[0] ?? 1
  return withMeasure(score, range.part, range.from, (m) => {
    const kept = {
      ...m,
      items: m.items.filter(
        (i) =>
          !(
            i.kind === 'placed' &&
            i.tick === tick &&
            staffOf(i) === staff &&
            directionMark(i).dynamic
          ),
      ),
    }
    return placed(kept, tick, direction(staff, el('dynamics', {}, [el(mark)])))
  })
}

/** The hairpin starting at the range's first measure, under its first
 * staff. */
export function hairpinAt(score: EditScore, range: Range): Hairpin | undefined {
  const m = score.parts[range.part]!.measures[range.from]!
  const staff = range.staves[0] ?? 1
  for (const item of m.items)
    if (item.kind === 'placed' && item.tick === 0 && staffOf(item) === staff) {
      const { wedge } = directionMark(item)
      if (wedge === 'crescendo' || wedge === 'diminuendo') return wedge
    }
  return undefined
}

/** A hairpin under the range's first staff, from the start of its first
 * measure to the end of its last, in place of one starting there. */
export function setHairpin(
  score: EditScore,
  range: Range,
  kind: Hairpin,
): EditScore {
  const staff = range.staves[0] ?? 1
  const part = score.parts[range.part]!
  const end = capacity(part.measures[range.to]!, timesOf(part)[range.to]!)
  // shortcut: always wedge number 1; overlapping hairpins on one staff need
  // a free number once the editor can make them
  let s = withMeasure(score, range.part, range.from, (m) => {
    const old = m.items.find(
      (i) =>
        i.kind === 'placed' &&
        i.tick === 0 &&
        staffOf(i) === staff &&
        (directionMark(i).wedge === 'crescendo' ||
          directionMark(i).wedge === 'diminuendo'),
    )
    const kept = old ? { ...m, items: m.items.filter((i) => i !== old) } : m
    return placed(kept, 0, direction(staff, el('wedge', { type: kind, number: '1' })))
  })
  s = withMeasure(s, range.part, range.to, (m) =>
    placed(m, end, direction(staff, el('wedge', { type: 'stop', number: '1' }))),
  )
  return s
}

// --- articulations

export const ARTICULATIONS = [
  'staccato',
  'tenuto',
  'accent',
  'strong-accent',
  'staccatissimo',
] as const
export type Articulation = (typeof ARTICULATIONS)[number]

const articulationsOf = (n: Note) => n.notations.find((x) => x.name === 'articulations')
const has = (e: Event, kind: string) => {
  const a = articulationsOf(e.notes[0]!)
  return !!a && !!child(a, kind)
}

/** The articulations every note of the range has. */
export function articulationsIn(score: EditScore, range: Range): Articulation[] {
  const events = pitchedEvents(score, range)
  return events.length
    ? ARTICULATIONS.filter((k) => events.every((e) => has(e.event, k)))
    : []
}

/** An articulation on every note (chord) of the range; when every one has
 * it already, it is taken off them all. */
export function toggleArticulation(
  score: EditScore,
  range: Range,
  kind: Articulation,
): EditScore {
  const off = articulationsIn(score, range).includes(kind)
  return mapEvents(score, range, (e) => {
    if (has(e, kind) !== off) return e
    const [first, ...rest] = e.notes
    const old = articulationsOf(first!)
    const marks = old
      ? elements(old).filter((x) => x.name !== kind)
      : []
    const next = off ? marks : [...marks, el(kind)]
    const notations = first!.notations.filter((x) => x !== old)
    // <articulations> goes where it was, or first
    const at = old ? first!.notations.indexOf(old) : 0
    if (next.length) notations.splice(at, 0, el('articulations', old?.attrs ?? {}, next))
    return { ...e, notes: [{ ...first!, notations }, ...rest] }
  })
}

// --- pitches

/** Every note of the range moved a semitone, a step of the scale or an
 * octave (as movePitch moves one), its accidentals set again. */
export function transposeRange(
  score: EditScore,
  range: Range,
  by: 'semitone' | 'step' | 'octave',
  dir: 1 | -1,
): EditScore {
  const part = score.parts[range.part]!
  const moved = (p: Pitch, fifths: number): Pitch =>
    by === 'octave'
      ? { ...p, octave: p.octave + dir }
      : by === 'step'
        ? stepPitch(p, dir, fifths)
        : spellMidi(midiOf(p) + dir, fifths, dir)
  const s = mapEvents(score, range, (e, voice, m) => ({
    ...e,
    notes: e.notes.map((n) =>
      n.pitch
        ? { ...n, pitch: moved(n.pitch, keyIn(part, m, noteStaff(n, voice))) }
        : n,
    ),
  }))
  return eachMeasure(s, range, (m, i) => respelled(s, range, m, i))
}

// --- voices, stems, beams and staves

/** The range's first voice moved to the second voice, on each of its
 * staves: what the second voice had moves to the first (rests where it had
 * none), so nothing is lost. Measures whose first voice has no notes stay
 * as they are. */
export function moveToVoice2(score: EditScore, range: Range): EditScore {
  const ids = idMaker(score)
  const times = timesOf(score.parts[range.part]!)
  return eachMeasure(score, range, (m, i) => {
    const time = times[i]!
    let out = m
    for (const staff of range.staves) {
      const one = voiceIndex(out, staff, 1)
      if (one < 0 || !out.voices[one]!.events.some(isPitched)) continue
      const { measure, index: two } = ensureVoice(out, time, staff, 2, ids)
      const first = voiceIndex(measure, staff, 1)
      const voices = [...measure.voices]
      const a = voices[first]!
      const b = voices[two]!
      const cap = capacity(measure, time) || barTicks(time)
      const holds = b.events.some(isPitched)
      voices[first] = {
        ...a,
        events: holds ? b.events : restEvents(time, 0, cap, () => ids('r')),
      }
      voices[two] = { ...b, events: a.events }
      out = { ...measure, voices }
    }
    return out
  })
}

const MIDDLE_LINE: Record<string, number> = { G: 34, F: 22, C: 28 }
const diatonic = (p: Pitch) => p.octave * 7 + 'CDEFGAB'.indexOf(p.step)

/** Every note's stem turned the other way. A stem the engraving chose
 * turns from where it would go: down in a second voice, up in a first voice
 * beside another, else by the notes' place against the middle line. */
export function flipStems(score: EditScore, range: Range): EditScore {
  const part = score.parts[range.part]!
  return mapEvents(score, range, (e, voice, m) => {
    const measure = part.measures[m]!
    const now = textOf(e.stem)
    let up: boolean
    if (now === 'up' || now === 'down') up = now === 'down'
    else {
      const second = voiceIndex(measure, voice.staff, 2)
      const shared = second >= 0
      const isSecond = shared && measure.voices[second] === voice
      if (shared) up = isSecond
      else {
        const middle = MIDDLE_LINE[clefIn(part, m, voice.staff)] ?? 34
        const pitches = e.notes.flatMap((n) => (n.pitch ? [diatonic(n.pitch)] : []))
        const mean = pitches.reduce((a, b) => a + b, 0) / pitches.length
        // the engraving puts the stem down from the middle line up
        up = mean >= middle
      }
    }
    return { ...e, stem: el('stem', {}, [up ? 'up' : 'down']) }
  })
}

/** The range's notes shorter than a quarter beamed together, one group per
 * run in each measure (rests and longer notes still break it). An edit in
 * the measure later beams it by the beat again. */
export function beamTogether(score: EditScore, range: Range): EditScore {
  const times = timesOf(score.parts[range.part]!)
  return eachMeasure(score, range, (m, i) => ({
    ...m,
    voices: m.voices.map((v) =>
      range.staves.includes(v.staff)
        ? { ...v, events: beamed(v.events, times[i]!, Infinity) }
        : v,
    ),
  }))
}

/** The range's notes drawn on the staff below (`dir` 1) or above (-1),
 * staying in their voice (cross-staff notes, as MusicXML writes them);
 * notes with no staff that way stay. */
export function moveToStaff(
  score: EditScore,
  range: Range,
  dir: 1 | -1,
): EditScore {
  const staves = partStaves(score.parts[range.part]!)
  const s = mapEvents(score, range, (e, voice) => {
    let moved = false
    const notes = e.notes.map((n) => {
      const to = noteStaff(n, voice) + dir
      if (!n.pitch || to < 1 || to > staves) return n
      moved = true
      const { staff: _, ...rest } = n
      return to === voice.staff ? rest : { ...rest, staff: to }
    })
    return moved ? { ...e, notes } : e
  })
  return eachMeasure(s, range, (m, i) => respelled(s, range, m, i))
}

/** Del on a range: each of its staves cleared to a rest filling every
 * measure; second voices go. */
export function clearRange(score: EditScore, range: Range): EditScore {
  const ids = idMaker(score)
  const times = timesOf(score.parts[range.part]!)
  const marks = carriedItems(score, range)
  return eachMeasure(score, range, (m, i) => {
    const time = times[i]!
    const cap = capacity(m, time) || barTicks(time)
    const voices: Voice[] = []
    for (const v of m.voices) {
      if (!range.staves.includes(v.staff)) voices.push(v)
      else if (!voices.some((x) => x.staff === v.staff))
        voices.push({ ...v, events: restEvents(time, 0, cap, () => ids('r')) })
    }
    return { ...m, items: m.items.filter((x) => !marks.has(x)), voices }
  })
}

// --- what a range carries

// direction types attached to the notes; the lines among them pair a start
// with a stop of the same number
const LINES = new Set(['wedge', 'pedal', 'octave-shift', 'dashes', 'bracket'])
const ATTACHED = new Set(['dynamics', ...LINES])

function attached(item: Item): item is Placed {
  if (item.kind !== 'placed') return false
  if (item.el.name === 'harmony') return true
  if (item.el.name !== 'direction') return false
  const types = elements(item.el, 'direction-type').flatMap((t) => elements(t))
  return types.length > 0 && types.every((t) => ATTACHED.has(t.name))
}

const lineEnd = (x: XmlElement) =>
  x.attrs.type === 'stop'
    ? 'stop'
    : x.attrs.type === 'continue' || x.attrs.type === 'change'
      ? undefined
      : 'start'

/** The marks at a tick of the range's measures, on its staves, that it
 * carries: dynamics and chord symbols, and lines whose start and stop are
 * both inside it. */
function carriedItems(score: EditScore, range: Range): Set<Item> {
  const part = score.parts[range.part]!
  const open = new Map<string, Placed>()
  const crossing = new Set<Placed>()
  const out = new Set<Item>()
  for (let m = range.from; m <= range.to; m++)
    for (const item of part.measures[m]!.items) {
      if (!attached(item) || !range.staves.includes(staffOf(item))) continue
      out.add(item)
      for (const type of elements(item.el, 'direction-type'))
        for (const line of elements(type)) {
          if (!LINES.has(line.name)) continue
          const key = `${line.name}:${line.attrs.number ?? '1'}:${staffOf(item)}`
          const end = lineEnd(line)
          if (end === 'start') open.set(key, item)
          else if (end === 'stop' && !open.delete(key)) crossing.add(item)
        }
    }
  for (const item of [...crossing, ...open.values()]) out.delete(item)
  return out
}

/** Copied voices without the halves of slurs and ties whose other end is
 * outside the copy. Ties pair by staff and pitch, slurs by number. */
function closedLines(measures: Clip['measures']): Clip['measures'] {
  const open = new Map<string, unknown>()
  const loose = new Set<unknown>()
  const each = (fn: (n: Note, staff: number) => void) => {
    for (const staves of measures)
      for (const { staff, voices } of staves)
        for (const v of voices)
          for (const e of v.events) for (const n of e.notes) fn(n, staff)
  }
  each((n, staff) => {
    const slurs = n.notations.filter((x) => x.name === 'slur')
    for (const end of ['stop', 'start'] as const) {
      for (const x of slurs) {
        if (lineEnd(x) !== end) continue
        const key = `slur:${x.attrs.number ?? '1'}`
        if (end === 'start') open.set(key, x)
        else if (!open.delete(key)) loose.add(x)
      }
      const tie = n.pitch && `tie:${staff}:${midiOf(n.pitch)}`
      if (!tie) continue
      if (end === 'stop' && n.tieStop && !open.delete(tie))
        loose.add(`${n.id}:stop`)
      if (end === 'start' && n.tieStart) open.set(tie, `${n.id}:start`)
    }
  })
  for (const x of open.values()) loose.add(x)
  if (!loose.size) return measures
  return measures.map((staves) =>
    staves.map((c) => ({
      ...c,
      voices: c.voices.map((v) => ({
        ...v,
        events: v.events.map((e) => ({
          ...e,
          notes: e.notes.map((n) => {
            const cut = (end: string) => loose.has(`${n.id}:${end}`)
            if (!cut('start') && !cut('stop') && !n.notations.some((x) => loose.has(x)))
              return n
            return {
              ...n,
              ...(cut('start') && { tieStart: undefined }),
              ...(cut('stop') && { tieStop: undefined }),
              notations: n.notations.filter(
                (x) =>
                  !loose.has(x) && !(x.name === 'tied' && cut(x.attrs.type ?? '')),
              ),
            }
          }),
        })),
      })),
    })),
  )
}

/** A mark moved onto another staff: its <staff> in place, or added before
 * the children MusicXML puts after it. */
function onStaff(item: XmlElement, staff: number): XmlElement {
  const children = [...item.children]
  const own = children.findIndex((c) => typeof c !== 'string' && c.name === 'staff')
  const after = children.findIndex(
    (c) => typeof c !== 'string' && (c.name === 'sound' || c.name === 'listening'),
  )
  const at = own >= 0 ? own : after >= 0 ? after : children.length
  children.splice(at, own >= 0 ? 1 : 0, el('staff', {}, [String(staff)]))
  return { ...item, children }
}

// --- copy and paste

/** Copied measures: for each, the voices and marks of each copied staff,
 * by the staff's place in the copy (0 for the first). */
export interface Clip {
  measures: { staff: number; voices: Voice[]; items: Placed[] }[][]
}

export function copyRange(score: EditScore, range: Range): Clip {
  const part = score.parts[range.part]!
  const first = Math.min(...range.staves)
  const marks = carriedItems(score, range)
  return {
    measures: closedLines(
      part.measures.slice(range.from, range.to + 1).map((m) =>
        [...range.staves].sort((a, b) => a - b).map((staff) => ({
          staff: staff - first,
          voices: m.voices.filter((v) => v.staff === staff),
          items: m.items.filter(
            (x): x is Placed => attached(x) && marks.has(x) && staffOf(x) === staff,
          ),
        })),
      ),
    ),
  }
}

// a voice's events with new ids, moved by `shift` staves, filled with rests
// to `cap` ticks
function pasted(
  voice: Voice,
  staff: number,
  staves: number,
  name: string,
  cap: number,
  time: ReturnType<typeof timesOf>[number],
  ids: Ids,
): Voice {
  const shift = staff - voice.staff
  const events = voice.events.map((e) => ({
    ...e,
    notes: e.notes.map((n) => {
      const { staff: own, ...rest } = n
      const to = own === undefined ? undefined : own + shift
      return {
        ...rest,
        id: ids(n.pitch ? 'n' : 'r'),
        ...(to !== undefined && to >= 1 && to <= staves && to !== staff && { staff: to }),
      }
    }),
  }))
  const length = voiceTicks(events)
  return {
    staff,
    voice: name,
    events:
      length < cap ? [...events, ...restEvents(time, length, cap, () => ids('r'))] : events,
  }
}

/** Pastes a copy at the caret's measure and staff, measure for measure,
 * in place of the music and marks those measures hold on those staves
 * (measures are added at the end as needed). The pasted measures come back
 * as the range.
 * shortcut: a copy from another meter is padded with rests or left
 * over-full rather than written again across the barlines; rewrite it
 * through writeEvent if pasting between meters becomes common. */
export function pasteClip(
  score: EditScore,
  caret: Caret,
  clip: Clip,
): EditResult & { range: Range } {
  const ids = idMaker(score)
  let s = score
  const last = caret.measure + clip.measures.length - 1
  while (s.parts[caret.part]!.measures.length <= last) s = appendMeasure(s, ids)
  const part = s.parts[caret.part]!
  const staves = partStaves(part)
  const times = timesOf(part)
  const range: Range = {
    part: caret.part,
    from: caret.measure,
    to: last,
    staves: [
      ...new Set(
        clip.measures.flat().flatMap((c) => {
          const staff = caret.staff + c.staff
          return staff <= staves ? [staff] : []
        }),
      ),
    ],
  }
  const under = carriedItems(s, range)
  s = eachMeasure(s, range, (m, i) => {
    const time = times[i]!
    const cap = capacity(m, time) || barTicks(time)
    let out = { ...m, items: m.items.filter((x) => !under.has(x)) }
    for (const copied of clip.measures[i - caret.measure]!) {
      const staff = caret.staff + copied.staff
      if (staff > staves) continue
      const voices = out.voices.filter((v) => v.staff !== staff)
      const at = voices.filter((v) => v.staff < staff).length
      voices.splice(
        at,
        0,
        ...copied.voices.map((v, k) =>
          pasted(v, staff, staves, String((staff - 1) * 4 + k + 1), cap, time, ids),
        ),
      )
      out = spelled({ ...out, voices }, staff, keyIn(part, i, staff))
      for (const item of copied.items)
        out = placed(out, item.tick, onStaff(item.el, staff))
    }
    return out
  })
  const { selected: _, ...at } = caret
  return { score: s, caret: { ...at, tick: 0 }, range }
}
