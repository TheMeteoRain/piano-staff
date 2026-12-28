// The editor's edits, as pure functions of the score and the caret: each
// returns the new score, where the caret goes, and (when measures are
// removed) where each old measure went. Writing replaces what is at the
// caret, never pushes the music after it along; measures always add up:
// what isn't written is rests, and a note longer than what's left of its
// measure is split at the barline and tied into the next one, which is added
// at the end of the piece when there is none.

import {
  clampCaret,
  eventAt,
  voiceIndex,
  withStarts,
  type Caret,
  type Selected,
} from './caret'
import {
  barTicks,
  beatTicks,
  capacity,
  restEvents,
  spansOf,
  splitAtBarline,
  tiedEvents,
  timesOf,
  voiceTicks,
} from './fill'
import {
  TYPE_QUARTERS,
  lengthTicks,
  numberedFrom,
  partStaves,
  type EditMeasure,
  type EditPart,
  type EditScore,
  type Event,
  type Length,
  type Note,
  type Pitch,
  type Time,
  type Voice,
} from './model'
import { keyAlter, midiOf, spellMidi, stepPitch } from './pitch'
import { el, textOf, type XmlElement } from './xml'

export interface EditResult {
  score: EditScore
  caret: Caret
  /** for each measure before the edit, its index after it (null: deleted);
   * given only when measures were removed */
  measureMap?: (number | null)[]
}

// --- ids: every new measure, note and rest gets one no element has

export function idMaker(score: EditScore) {
  const taken = new Set<string>()
  for (const p of score.parts)
    for (const m of p.measures) {
      taken.add(m.id)
      for (const v of m.voices)
        for (const e of v.events) for (const n of e.notes) taken.add(n.id)
    }
  let k = 0
  return (prefix = 'e') => {
    let id = `${prefix}${++k}`
    while (taken.has(id)) id = `${prefix}${++k}`
    taken.add(id)
    return id
  }
}
export type Ids = ReturnType<typeof idMaker>

// --- copying the path to what changes

export function withMeasure(
  score: EditScore,
  part: number,
  index: number,
  change: (m: EditMeasure) => EditMeasure,
): EditScore {
  return {
    ...score,
    parts: score.parts.map((p, i) =>
      i !== part
        ? p
        : {
            ...p,
            measures: p.measures.map((m, j) => (j === index ? change(m) : m)),
          },
    ),
  }
}

/** The staff's key signature in force in a measure (fifths). */
export function keyIn(part: EditPart, measure: number, staff: number): number {
  let fifths = 0
  for (const m of part.measures.slice(0, measure + 1))
    for (const item of m.items)
      if (item.kind === 'attributes' && item.tick === 0)
        for (const k of item.keys)
          if (!k.number || k.number === staff) fifths = k.fifths
  return fifths
}

/** The clef sign in force for a staff at a measure's start ("G", "F", …). */
export function clefIn(part: EditPart, measure: number, staff: number) {
  let sign = staff === 1 ? 'G' : 'F'
  for (const m of part.measures.slice(0, measure + 1))
    for (const item of m.items)
      if (item.kind === 'attributes')
        for (const c of item.clefs)
          if ((c.number ?? 1) === staff) sign = c.sign
  return sign
}

// a free voice name for a new voice on a staff: MuseScore's (1–4 on the
// first staff, 5–8 on the second, …) unless the measure uses it already
function voiceName(m: EditMeasure, staff: number, voice: 1 | 2) {
  const used = new Set(m.voices.map((v) => v.voice))
  let n = (staff - 1) * 4 + voice
  while (used.has(String(n))) n++
  return String(n)
}

/** The measure with the caret's voice in it: a missing voice is added,
 * filled with rests (a first voice before the staff's others). */
export function ensureVoice(
  m: EditMeasure,
  time: Time,
  staff: number,
  voice: 1 | 2,
  ids: Ids,
): { measure: EditMeasure; index: number } {
  let index = voiceIndex(m, staff, voice)
  if (index >= 0) return { measure: m, index }
  if (voice === 2 && voiceIndex(m, staff, 1) < 0)
    m = ensureVoice(m, time, staff, 1, ids).measure
  const cap = capacity(m, time) || barTicks(time)
  const added: Voice = {
    staff,
    voice: voiceName(m, staff, voice),
    events: restEvents(time, 0, cap, () => ids('r')),
  }
  // after the voices of this staff and the ones before it
  index = m.voices.filter((v) => v.staff <= staff).length
  const voices = [...m.voices]
  voices.splice(index, 0, added)
  return { measure: { ...m, voices }, index }
}

/** An empty measure after the part's last, in the time in force, with a
 * whole-bar rest in each staff's first voice; the piece's closing barline
 * moves to it. */
export function appendMeasure(score: EditScore, ids: Ids): EditScore {
  return {
    ...score,
    parts: score.parts.map((p, pi) => {
      const last = p.measures.at(-1)!
      const time = timesOf(p).at(-1)!
      const closing = last.barlines.filter(
        (b) =>
          b.attrs.location !== 'left' &&
          textOf(b, 'bar-style') === 'light-heavy' &&
          !b.children.some((c) => typeof c !== 'string' && c.name === 'repeat'),
      )
      const added: EditMeasure = {
        id: ids(pi ? `p${pi + 1}m` : 'm'),
        attrs: {},
        barlines: closing,
        items: [],
        voices: Array.from({ length: partStaves(p) }, (_, s) => ({
          staff: s + 1,
          voice: String(s * 4 + 1),
          events: restEvents(time, 0, barTicks(time), () => ids('r')),
        })),
      }
      return {
        ...p,
        measures: numberedFrom(
          [
            ...p.measures.slice(0, -1),
            { ...last, barlines: last.barlines.filter((b) => !closing.includes(b)) },
            added,
          ],
          p.measures.length,
        ),
      }
    }),
  }
}

// --- rests, beams and accidentals kept right in the measures written

const isPlainRest = (e: Event) =>
  e.notes.length === 1 &&
  !e.notes[0]!.pitch &&
  !!e.notes[0]!.rest &&
  !e.grace &&
  e.notes[0]!.notations.length === 0

/** Runs of rests rewritten as the meter groups them (a whole empty bar is
 * one bar rest); a run already grouped so keeps its ids. */
export function tidyRests(
  events: Event[],
  time: Time,
  cap: number,
  ids: Ids,
) {
  const out: Event[] = []
  let run: { from: number; events: Event[] } | undefined
  const flush = (to: number) => {
    if (!run) return
    const fresh = restEvents(time, run.from, to, () => ids('r'))
    const same =
      fresh.length === run.events.length &&
      fresh.every(
        (e, i) =>
          e.ticks === run!.events[i]!.ticks &&
          e.length.type === run!.events[i]!.length.type &&
          e.length.dots === run!.events[i]!.length.dots &&
          !!e.notes[0]!.rest?.measure === !!run!.events[i]!.notes[0]!.rest?.measure,
      )
    out.push(...(same ? run.events : fresh))
    run = undefined
  }
  for (const { event, start } of withStarts(events)) {
    if (isPlainRest(event)) {
      run ??= { from: start, events: [] }
      run.events.push(event)
    } else {
      flush(start)
      out.push(event)
    }
  }
  flush(voiceTicks(events))
  return out
}

const BEAM_LEVELS: Partial<Record<string, number>> = {
  eighth: 1,
  '16th': 2,
  '32nd': 3,
  '64th': 4,
}

/** Beams for a voice's notes shorter than a quarter, one group per beat or
 * per `span` ticks (rests and longer notes break a group). A tuplet that
 * runs over several beats stays one group. */
export function beamed(
  events: Event[],
  time: Time,
  span = beatTicks(time),
): Event[] {
  const beat = span
  const level = (e: Event) =>
    e.notes.some((n) => n.pitch) && !e.grace
      ? (BEAM_LEVELS[e.length.type ?? ''] ?? 0)
      : 0
  const groups: number[][] = []
  let group: number[] = []
  let window = -1
  let tuplet = { from: 0, to: 0 }
  for (const { event, start, index } of withStarts(events)) {
    if (event.grace) continue
    const t = event.length.tuplet
    if (t && start >= tuplet.to) {
      const one = { type: t.normalType ?? event.length.type, dots: 0 }
      tuplet = { from: start, to: start + t.normal * (lengthTicks(one) ?? 0) }
    }
    const w = Math.floor((t ? tuplet.from : start) / beat)
    if (!level(event) || w !== window) {
      if (group.length > 1) groups.push(group)
      group = []
    }
    window = w
    if (level(event)) group.push(index)
    else window = -1
  }
  if (group.length > 1) groups.push(group)
  const beams = new Map<number, XmlElement[]>()
  for (const g of groups)
    g.forEach((index, i) => {
      const own = level(events[index]!)
      const before = i > 0 ? level(events[g[i - 1]!]!) : 0
      const after = i < g.length - 1 ? level(events[g[i + 1]!]!) : 0
      const list: XmlElement[] = []
      for (let n = 1; n <= own; n++) {
        const value =
          n === 1
            ? i === 0
              ? 'begin'
              : i === g.length - 1
                ? 'end'
                : 'continue'
            : before >= n && after >= n
              ? 'continue'
              : before >= n
                ? 'end'
                : after >= n
                  ? 'begin'
                  : i === 0
                    ? 'forward hook'
                    : 'backward hook'
        list.push(el('beam', { number: String(n) }, [value]))
      }
      beams.set(index, list)
    })
  return events.map((e, i) => {
    const b = beams.get(i) ?? []
    return e.beams.length || b.length ? { ...e, beams: b } : e
  })
}

/** The accidental printed for each alteration. */
export const ACCIDENTALS: Record<number, string> = {
  [-2]: 'flat-flat',
  [-1]: 'flat',
  0: 'natural',
  1: 'sharp',
  2: 'double-sharp',
}

/** The accidentals a staff's notes in a measure show: where a note differs
 * from the key or from the same note earlier in the measure. A note tied
 * from before shows none; a cautionary accidental is kept. */
export function spelled(
  m: EditMeasure,
  staff: number,
  fifths: number,
): EditMeasure {
  const heard = new Map<string, number>()
  const notes: { tick: number; v: number; e: number; n: number }[] = []
  m.voices.forEach((voice, v) => {
    for (const { event, start, index } of withStarts(voice.events))
      event.notes.forEach((note, n) => {
        if (note.pitch && (note.staff ?? voice.staff) === staff)
          notes.push({ tick: start, v, e: index, n })
      })
  })
  notes.sort((a, b) => a.tick - b.tick)
  const shown = new Map<string, XmlElement | undefined>()
  for (const at of notes) {
    const note = m.voices[at.v]!.events[at.e]!.notes[at.n]!
    const p = note.pitch!
    const key = `${p.step}${p.octave}`
    const alter = p.alter ?? 0
    const before = heard.get(key) ?? keyAlter(fifths, p.step)
    heard.set(key, alter)
    const cautionary =
      note.accidental &&
      (note.accidental.attrs.cautionary === 'yes' ||
        note.accidental.attrs.parentheses === 'yes')
    shown.set(
      `${at.v}/${at.e}/${at.n}`,
      cautionary
        ? note.accidental
        : alter !== before && !note.tieStop && ACCIDENTALS[alter]
          ? el('accidental', {}, [ACCIDENTALS[alter]!])
          : undefined,
    )
  }
  return {
    ...m,
    voices: m.voices.map((voice, v) => ({
      ...voice,
      events: voice.events.map((event, e) => ({
        ...event,
        notes: event.notes.map((note, n) => {
          const k = `${v}/${e}/${n}`
          if (!shown.has(k)) return note
          const { accidental: _, ...rest } = note
          const a = shown.get(k)
          return a ? { ...rest, accidental: a } : rest
        }),
      })),
    })),
  }
}

// --- writing an event into a voice

/** The events of a voice with [from, from + inserted) replaced: an event cut
 * at the start keeps its head (a note as tied pieces, a rest as rests), and
 * one cut at the end leaves rests for its tail. Music that ran short of
 * `from` gets rests up to it. */
function replaced(
  events: Event[],
  from: number,
  inserted: Event,
  time: Time,
  ids: Ids,
): Event[] {
  const to = from + inserted.ticks
  const rests = (a: number, b: number) =>
    b > a ? restEvents(time, a, b, () => ids('r')) : []
  const out: Event[] = []
  let placed = false
  const place = () => {
    if (!placed) out.push(inserted)
    placed = true
  }
  for (const { event, start } of withStarts(events)) {
    const end = start + event.ticks
    if (end < from || (end === from && event.ticks > 0) || start >= to) {
      if (start >= to) place()
      out.push(event)
      continue
    }
    if (event.ticks === 0) {
      // a grace note at the start of what is replaced goes with it
      if (start > from) continue
      out.push(event)
      continue
    }
    if (start < from) {
      const head = from - start
      if (event.notes.some((n) => n.pitch)) {
        const pieces = tiedEvents(event, spansOf(head), () => ids())
        const last = pieces.at(-1)!
        pieces[pieces.length - 1] = {
          ...last,
          notes: last.notes.map((n) => ({
            ...n,
            tieStart: undefined,
            notations: n.notations.filter(
              (x) => !(x.name === 'tied' && x.attrs.type === 'start'),
            ),
          })),
        }
        out.push(...pieces)
      } else out.push(...rests(start, from))
    }
    place()
    if (end > to) out.push(...rests(to, end))
  }
  const total = voiceTicks(events)
  if (!placed) {
    out.push(...rests(total, from))
    out.push(inserted)
  }
  return out
}

export interface Written {
  score: EditScore
  /** where the event (its first piece) starts and where it ends */
  at: Selected
  end: { measure: number; tick: number }
}

/** Writes an event at a tick of the caret's voice in a measure, replacing
 * what is there. A note longer than the measure's room is split and tied
 * on into the next measures, added as needed; a rest is split too. The
 * measures written are tidied: rests regrouped, beams and accidentals
 * set again. */
export function writeEvent(
  score: EditScore,
  caret: Caret,
  measure: number,
  tick: number,
  event: Event,
  ids: Ids,
): Written {
  let s = score
  let m = measure
  let t = tick
  // the pieces still to write from tick t of measure m
  let pieces: Event[] = [event]
  let first: Selected | undefined
  for (;;) {
    while (s.parts[caret.part]!.measures.length <= m) s = appendMeasure(s, ids)
    const part = s.parts[caret.part]!
    const time = timesOf(part)[m]!
    const fifths = keyIn(part, m, caret.staff)
    const carry: Event[] = []
    let end = t
    s = withMeasure(s, caret.part, m, (old) => {
      const { measure: withVoice, index } = ensureVoice(
        old,
        time,
        caret.staff,
        caret.voice,
        ids,
      )
      const voice = withVoice.voices[index]!
      const cap = Math.max(
        capacity(withVoice, time),
        voiceTicks(voice.events),
      )
      let events = voice.events
      for (const piece of pieces) {
        if (carry.length) {
          carry.push(piece)
          continue
        }
        const split = splitAtBarline(piece, end, cap, () => ids())
        for (const here of split.here) {
          events = replaced(events, end, here, time, ids)
          end += here.ticks
        }
        carry.push(...split.carry)
      }
      events = beamed(tidyRests(events, time, cap, ids), time)
      const voices = [...withVoice.voices]
      voices[index] = { ...voice, events }
      return spelled({ ...withVoice, voices }, caret.staff, fifths)
    })
    first ??= { measure: m, tick: t }
    pieces = carry
    if (!pieces.length) {
      if (end >= measureLength(s, caret, m)) {
        while (s.parts[caret.part]!.measures.length <= m + 1)
          s = appendMeasure(s, ids)
        return { score: s, at: first, end: { measure: m + 1, tick: 0 } }
      }
      return { score: s, at: first, end: { measure: m, tick: end } }
    }
    m++
    t = 0
  }
}

// how long the caret's voice of a measure runs, or its capacity
function measureLength(score: EditScore, caret: Caret, m: number) {
  const part = score.parts[caret.part]!
  const measure = part.measures[m]!
  const time = timesOf(part)[m]!
  const v = measure.voices[voiceIndex(measure, caret.staff, caret.voice)]
  return Math.max(capacity(measure, time), v ? voiceTicks(v.events) : 0)
}

const note = (id: string, pitch: Pitch): Note => ({
  id,
  pitch,
  notations: [],
  attrs: {},
  extra: [],
})

const eventOf = (length: Length, notes: Note[]): Event => ({
  ticks: lengthTicks(length) ?? 0,
  length,
  notes,
  beams: [],
  lyrics: [],
})

/** The event the caret's selection points at, with its voice. */
function selectedEvent(score: EditScore, caret: Caret) {
  const sel = caret.selected
  const found = sel && eventAt(score, caret, sel.measure, sel.tick)
  return found && { ...found, measure: sel!.measure }
}

function written(w: Written, caret: Caret, note?: number): EditResult {
  return {
    score: w.score,
    caret: {
      ...caret,
      measure: w.end.measure,
      tick: w.end.tick,
      selected: { ...w.at, ...(note !== undefined && { note }) },
    },
  }
}

// --- the ops

/** Writes a note (or a chord) of a length at the caret, replacing what is
 * there but keeping its lyrics; the caret moves on past it and the note is
 * selected. */
export function addNote(
  score: EditScore,
  caret: Caret,
  pitches: Pitch[],
  length: Length,
): EditResult {
  const ids = idMaker(score)
  const event = {
    ...eventOf(
      length,
      pitches.map((p) => note(ids('n'), p)),
    ),
    lyrics: eventAt(score, caret, caret.measure, caret.tick)?.event.lyrics ?? [],
  }
  return written(
    writeEvent(score, caret, caret.measure, caret.tick, event, ids),
    caret,
    pitches.length - 1,
  )
}

/** Writes a rest of a length at the caret, as addNote does. */
export function addRest(
  score: EditScore,
  caret: Caret,
  length: Length,
): EditResult {
  const ids = idMaker(score)
  const event: Event = {
    ...eventOf(length, []),
    notes: [{ id: ids('r'), rest: {}, notations: [], attrs: {}, extra: [] }],
  }
  return written(
    writeEvent(score, caret, caret.measure, caret.tick, event, ids),
    caret,
  )
}

/** Adds a pitch to the selected note, making it a chord (a pitch it has
 * already is left alone); with no note selected, writes it as addNote. */
export function addToChord(
  score: EditScore,
  caret: Caret,
  pitch: Pitch,
  length: Length,
): EditResult {
  const sel = selectedEvent(score, caret)
  if (!sel || !sel.event.notes.some((n) => n.pitch))
    return addNote(score, caret, [pitch], length)
  const has = sel.event.notes.findIndex(
    (n) => n.pitch && midiOf(n.pitch) === midiOf(pitch),
  )
  if (has >= 0)
    return { score, caret: { ...caret, selected: { ...caret.selected!, note: has } } }
  const ids = idMaker(score)
  const added = note(ids('n'), pitch)
  const tie = sel.event.notes.find((n) => n.pitch)!
  const event = {
    ...sel.event,
    notes: [
      ...sel.event.notes,
      {
        ...added,
        // a chord tied on ties its new note too
        ...(tie.tieStart && {
          tieStart: true,
          notations: [el('tied', { type: 'start' })],
        }),
      },
    ],
  }
  return {
    score: rewrite(score, caret, sel.measure, sel.index, event),
    caret: {
      ...caret,
      selected: { ...caret.selected!, note: event.notes.length - 1 },
    },
  }
}

// an event of a voice replaced by one of the same length, the measure's
// beams and accidentals set again
function rewrite(
  score: EditScore,
  caret: Caret,
  measure: number,
  index: number,
  event: Event,
): EditScore {
  const part = score.parts[caret.part]!
  const time = timesOf(part)[measure]!
  const fifths = keyIn(part, measure, caret.staff)
  return withMeasure(score, caret.part, measure, (m) => {
    const v = voiceIndex(m, caret.staff, caret.voice)
    const voice = m.voices[v]!
    const events = [...voice.events]
    events[index] = event
    const voices = [...m.voices]
    voices[v] = { ...voice, events: beamed(events, time) }
    return spelled({ ...m, voices }, caret.staff, fifths)
  })
}

/** Gives the selected note or rest a new length: written again from where
 * it starts (shorter leaves rests, longer replaces what follows); the caret
 * moves past it. Without a selection nothing changes. */
export function setLength(
  score: EditScore,
  caret: Caret,
  length: Length,
): EditResult {
  const sel = selectedEvent(score, caret)
  if (!sel || lengthTicks(length) === undefined) return { score, caret }
  const ids = idMaker(score)
  const event: Event = {
    ...sel.event,
    ticks: lengthTicks(length)!,
    length,
    beams: [],
    notes: sel.event.notes.map((n) => ({
      ...n,
      tieStart: undefined,
      notations: n.notations.filter(
        (x) => !(x.name === 'tied' && x.attrs.type === 'start'),
      ),
    })),
  }
  // the event's old place becomes rests first, so a shorter one leaves them
  const cleared = clearEvent(score, caret, sel.measure, sel.index, ids)
  return written(
    writeEvent(cleared, caret, sel.measure, sel.start, event, ids),
    caret,
    caret.selected?.note,
  )
}

/** Writes the selected note again at the caret, tied from it (the tie key):
 * only right after the selection; otherwise nothing changes. */
export function addTie(
  score: EditScore,
  caret: Caret,
  length: Length,
): EditResult {
  const sel = selectedEvent(score, caret)
  const pitches = sel?.event.notes.flatMap((n) => (n.pitch ? [n.pitch] : []))
  if (!sel || !pitches?.length) return { score, caret }
  const endsAt = sel.start + sel.event.ticks
  const follows =
    (sel.measure === caret.measure && endsAt === caret.tick) ||
    (sel.measure + 1 === caret.measure &&
      caret.tick === 0 &&
      endsAt >= measureLength(score, caret, sel.measure))
  if (!follows) return { score, caret }
  const tied = {
    ...sel.event,
    notes: sel.event.notes.map((n) =>
      n.pitch
        ? {
            ...n,
            tieStart: true,
            notations: [
              ...n.notations.filter(
                (x) => !(x.name === 'tied' && x.attrs.type === 'start'),
              ),
              el('tied', { type: 'start' }),
            ],
          }
        : n,
    ),
  }
  const s = rewrite(score, caret, sel.measure, sel.index, tied)
  const ids = idMaker(s)
  const event = eventOf(
    length,
    pitches.map((p) => ({
      ...note(ids('n'), p),
      tieStop: true,
      notations: [el('tied', { type: 'stop' })],
    })),
  )
  return written(
    writeEvent(s, caret, caret.measure, caret.tick, event, ids),
    caret,
  )
}

// the selected note's pitches changed (the one just added to a chord, or
// all of them)
function repitch(
  score: EditScore,
  caret: Caret,
  change: (p: Pitch, fifths: number) => Pitch,
): EditResult {
  const sel = selectedEvent(score, caret)
  if (!sel || !sel.event.notes.some((n) => n.pitch)) return { score, caret }
  const fifths = keyIn(score.parts[caret.part]!, sel.measure, caret.staff)
  const only = caret.selected?.note
  const event = {
    ...sel.event,
    notes: sel.event.notes.map((n, i) =>
      n.pitch && (only === undefined || only === i)
        ? { ...n, pitch: change(n.pitch, fifths) }
        : n,
    ),
  }
  return { score: rewrite(score, caret, sel.measure, sel.index, event), caret }
}

/** Flat (-1), natural (0) or sharp (1) for the selected note. */
export const setAccidental = (score: EditScore, caret: Caret, alter: number) =>
  repitch(score, caret, (p) => {
    const { alter: _, ...plain } = p
    return alter ? { ...plain, alter } : plain
  })

/** Moves the selected note a semitone (written with a sharp going up, a
 * flat going down, unless the key has the note), a step of the scale, or
 * an octave. */
export const movePitch = (
  score: EditScore,
  caret: Caret,
  by: 'semitone' | 'step' | 'octave',
  dir: 1 | -1,
) =>
  repitch(score, caret, (p, fifths) =>
    by === 'octave'
      ? { ...p, octave: p.octave + dir }
      : by === 'step'
        ? stepPitch(p, dir, fifths)
        : spellMidi(midiOf(p) + dir, fifths, dir),
  )

// an event cleared to rests, or in a measure holding more than it should,
// removed
function clearEvent(
  score: EditScore,
  caret: Caret,
  measure: number,
  index: number,
  ids: Ids,
): EditScore {
  const part = score.parts[caret.part]!
  const time = timesOf(part)[measure]!
  const fifths = keyIn(part, measure, caret.staff)
  return withMeasure(score, caret.part, measure, (m) => {
    const v = voiceIndex(m, caret.staff, caret.voice)
    const voice = m.voices[v]!
    const cap = capacity(m, time)
    const over = voiceTicks(voice.events) > cap && m.attrs.implicit !== 'yes'
    // a rest of the cleared note's length, regrouped with the rests
    // around it by the meter
    const events = over
      ? voice.events.filter((_, i) => i !== index)
      : voice.events.map((e, i) =>
          i === index
            ? {
                ticks: e.ticks,
                length: e.length,
                notes: [
                  {
                    id: ids('r'),
                    rest: {},
                    notations: [],
                    attrs: {},
                    extra: [],
                  },
                ],
                beams: [],
                lyrics: [],
              }
            : e,
        )
    const voices = [...m.voices]
    voices[v] = {
      ...voice,
      events: beamed(
        tidyRests(events, time, Math.max(cap, voiceTicks(events)), ids),
        time,
      ),
    }
    return spelled({ ...m, voices }, caret.staff, fifths)
  })
}

/** Del: the selected note (or the one at the caret) becomes rests; in a
 * measure holding more than its time allows, it is removed instead. The
 * caret goes to where it was. */
export function clearAtCaret(score: EditScore, caret: Caret): EditResult {
  const here = eventAt(score, caret, caret.measure, caret.tick)
  const target =
    selectedEvent(score, caret) ?? (here && { ...here, measure: caret.measure })
  if (!target) return { score, caret }
  const s = clearEvent(score, caret, target.measure, target.index, idMaker(score))
  const { selected: _, ...at } = caret
  return {
    score: s,
    caret: clampCaret(s, { ...at, measure: target.measure, tick: target.start }),
  }
}

/** Ctrl Del: deletes measures from–to (0-based, inclusive) in every part.
 * Numbered measures after them are numbered on; a piece keeps at least one
 * measure (its music cleared). */
export function deleteMeasures(
  score: EditScore,
  caret: Caret,
  from: number,
  to: number,
): EditResult {
  const count = score.parts[0]!.measures.length
  if (from === 0 && to >= count - 1) {
    const ids = idMaker(score)
    const cleared: EditScore = {
      ...score,
      parts: score.parts.map((p) => {
        const time = timesOf(p)[0]!
        const first = p.measures[0]!
        return {
          ...p,
          measures: [
            {
              ...first,
              barlines: p.measures.at(-1)!.barlines,
              voices: Array.from({ length: partStaves(p) }, (_, s) => ({
                staff: s + 1,
                voice: String(s * 4 + 1),
                events: restEvents(time, 0, barTicks(time), () => ids('r')),
              })),
            },
          ],
        }
      }),
    }
    return {
      score: cleared,
      caret: clampCaret(cleared, { ...caret, measure: 0, tick: 0, selected: undefined }),
      measureMap: Array.from({ length: count }, (_, i) => (i === 0 ? 0 : null)),
    }
  }
  const gone = to - from + 1
  const s: EditScore = {
    ...score,
    parts: score.parts.map((p) => {
      // what a deleted first measure set (key, time, clefs) carries on
      const kept = p.measures.filter((_, i) => i < from || i > to)
      const removed = p.measures.slice(from, to + 1)
      const carried = removed.flatMap((m) =>
        m.items.filter((i) => i.kind === 'attributes' && i.tick === 0),
      )
      const next = kept[from]
      if (next && carried.length)
        kept[from] = { ...next, items: [...carried, ...next.items] }
      const closing = p.measures.at(-1)!.barlines
      if (to >= p.measures.length - 1 && kept.length)
        kept[kept.length - 1] = { ...kept.at(-1)!, barlines: closing }
      return { ...p, measures: numberedFrom(kept, from) }
    }),
  }
  const map = Array.from({ length: count }, (_, i) =>
    i < from ? i : i > to ? i - gone : null,
  )
  return {
    score: s,
    caret: clampCaret(s, {
      ...caret,
      measure: Math.min(from, count - gone - 1),
      tick: 0,
      selected: undefined,
    }),
    measureMap: map,
  }
}


/** A dotted length that fits in ticks (a dotted 32nd would need 64ths). */
export const canDot = (length: Length) =>
  !!length.type && TYPE_QUARTERS[length.type] >= 1 / 8
