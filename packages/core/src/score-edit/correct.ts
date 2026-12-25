// Correcting what a score says at its start when it was misread (Details,
// and the Score details of an import). Unlike setKey, which keeps the
// pitches, a corrected key keeps the notes where they are on the staff: the
// page was read right and only its signature wrong, so the notes sound as
// the right signature says.
import { withStarts } from './caret'
import { measureOff } from './checks'
import { setTempo, setTime } from './marks'
import {
  TICKS,
  TYPE_QUARTERS,
  lengthTicks,
  partStaves,
  type EditMeasure,
  type EditPart,
  type EditScore,
  type Item,
  type Key,
  type Note,
  type NoteType,
} from './model'
import { ACCIDENTALS } from './ops'
import { keyAlter } from './pitch'
import { child, el, elements, textOf, type XmlElement } from './xml'

/** A key as the learner names it: its signature and, unless it is left
 * open ("G major or E minor"), its mode. */
export interface CorrectKey {
  fifths: number
  mode?: 'major' | 'minor'
}

/** What a correction changes; what it leaves out stays. */
export interface Correction {
  key?: CorrectKey
  time?: [number, number]
  /** in quarters a minute */
  tempo?: number
}

/** An alteration as the score had it and as the correction makes it. */
interface Alter {
  was: number
  now: number
}

/** The key a staff is in, as the score had it and as corrected. `running`
 * until the staff's next key change. */
interface StaffKey {
  was: number
  now: number
  running: boolean
}

const OCTAVES: Record<string, number> = { '8': 1, '15': 2, '22': 3 }

/** The octave line a direction starts or stops, as the octaves its notes
 * are written away from where they sound; none for another direction. */
function octaveShift(direction: XmlElement): number | undefined {
  for (const type of elements(direction, 'direction-type')) {
    const line = child(type, 'octave-shift')
    if (!line || line.attrs.type === 'continue') continue
    const octaves = OCTAVES[line.attrs.size ?? '8'] ?? 0
    return line.attrs.type === 'down' ? -octaves : line.attrs.type === 'up' ? octaves : 0
  }
  return undefined
}

const startKeys = (part: EditPart) =>
  part.measures[0]?.items.flatMap((i) => (i.kind === 'attributes' && i.tick === 0 ? i.keys : [])) ?? []

const isTied = (n: Note, type: 'start' | 'stop') =>
  !!(type === 'start' ? n.tieStart : n.tieStop) ||
  n.notations.some((x) => x.name === 'tied' && x.attrs.type === type)

/** One part with its key corrected to `key` from its first measure. */
function correctPartKey(part: EditPart, key: CorrectKey): EditPart {
  const staves = partStaves(part)
  const old = startKeys(part)
  const oldOf = (staff: number) => old.filter((k) => !k.number || k.number === staff).at(-1)
  const keys = new Map<number, StaffKey>()
  const shifts = new Map<number, number>()
  /** tied notes still to be continued, by where they sound */
  const ties = new Map<string, Alter>()
  const keyOf = (staff: number) => {
    let k = keys.get(staff)
    if (!k) keys.set(staff, (k = { was: oldOf(staff)?.fifths ?? 0, now: key.fifths, running: true }))
    return k
  }

  /** a key signature met after the start: the same one stated again is
   * corrected too, another one ends the correction on its staves */
  function meet(k: Key): Key {
    const on = k.number ? [k.number] : Array.from({ length: staves }, (_, i) => i + 1)
    const first = keyOf(on[0]!)
    const again = first.running && k.fifths === first.was
    const next = again ? key.fifths : k.fifths
    for (const staff of on) keys.set(staff, { was: k.fifths, now: next, running: again })
    if (!again) return k
    const mode = k.mode === oldOf(on[0]!)?.mode ? key.mode : k.mode
    return { ...k, fifths: next, mode }
  }

  const measures = part.measures.map((m, index): EditMeasure => {
    // accidentals hold in their measure for their place on the staff
    const carried = new Map<string, Alter>()
    const changed = new Map<Note, Note>()

    function read(note: Note, staff: number) {
      const p = note.pitch!
      const { was, now, running } = keyOf(staff)
      const place = `${staff}/${p.step}${p.octave + (shifts.get(staff) ?? 0)}`
      const sounding = `${staff}/${p.step}${p.octave}`
      const alter = p.alter ?? 0
      const tie = isTied(note, 'stop') ? ties.get(sounding) : undefined
      if (tie) ties.delete(sounding)
      const context = carried.get(place) ?? { was: keyAlter(was, p.step), now: keyAlter(now, p.step) }
      let result: Alter = { was: alter, now: alter }
      if (note.accidental) carried.set(place, result)
      else if (tie?.was === alter) result = tie
      else if (context.was === alter) result = context
      else {
        // altered with no accidental printed: the file means this pitch, so
        // it is kept, and shown where the corrected key would hide it
        carried.set(place, result)
        const name = ACCIDENTALS[alter]
        if (running && alter !== context.now && !isTied(note, 'stop') && name)
          changed.set(note, { ...note, accidental: el('accidental', {}, [name]) })
      }
      if (result.now !== alter) {
        const { alter: _, ...pitch } = p
        changed.set(note, { ...note, pitch: { ...pitch, ...(result.now && { alter: result.now }) } })
      }
      if (isTied(note, 'start')) ties.set(sounding, result)
    }

    // in playing order; at one tick keys and octave lines come first, then
    // grace notes, then the notes
    const steps: { tick: number; rank: number; run: () => void }[] = []
    const items = [...m.items]
    m.items.forEach((item, i) => {
      if (item.kind === 'attributes') {
        if (item.keys.length && (index > 0 || item.tick > 0))
          steps.push({
            tick: item.tick,
            rank: 0,
            run: () => {
              const met = item.keys.map(meet)
              if (met.some((k, j) => k !== item.keys[j])) items[i] = { ...item, keys: met }
            },
          })
        return
      }
      const shift = item.el.name === 'direction' ? octaveShift(item.el) : undefined
      if (shift === undefined) return
      steps.push({
        tick: item.tick + (Number(textOf(item.el, 'offset')) || 0),
        rank: 0,
        run: () => shifts.set(Number(textOf(item.el, 'staff')) || 1, shift),
      })
    })
    for (const voice of m.voices)
      for (const { event, start } of withStarts(voice.events))
        for (const note of event.notes)
          if (note.pitch)
            steps.push({
              tick: start,
              rank: event.grace ? 1 : 2,
              run: () => read(note, note.staff ?? voice.staff),
            })
    steps.sort((a, b) => a.tick - b.tick || a.rank - b.rank)
    for (const step of steps) step.run()

    if (index === 0) {
      const start: Key = { fifths: key.fifths, ...(key.mode && { mode: key.mode }), attrs: {} }
      const isHead = (i: Item) => i.kind === 'attributes' && i.tick === 0
      const at = items.findIndex(isHead)
      items.forEach((item, i) => {
        if (item.kind === 'attributes' && isHead(item)) items[i] = { ...item, keys: i === at ? [start] : [] }
      })
      if (at < 0)
        items.unshift({ kind: 'attributes', tick: 0, keys: [start], times: [], clefs: [], other: [] })
    }
    const voices = changed.size
      ? m.voices.map((v) => ({
          ...v,
          events: v.events.map((e) =>
            e.notes.some((n) => changed.has(n))
              ? { ...e, notes: e.notes.map((n) => changed.get(n) ?? n) }
              : e,
          ),
        }))
      : m.voices
    return changed.size || items.length !== m.items.length || items.some((x, i) => x !== m.items[i])
      ? { ...m, items, voices }
      : m
  })
  return { ...part, measures }
}

/**
 * The score with its first key signature corrected, up to the next key
 * change on each staff. Every note stays on its line or space: one with
 * its own accidental keeps its pitch, and one without takes the corrected
 * key's alteration, or that of the accidental (or the tie) it follows. A
 * note the file alters without printing an accidental keeps its pitch too.
 * A part for a transposing instrument moves by as much as the first part.
 */
export function correctKey(score: EditScore, key: CorrectKey): EditScore {
  const first = startKeys(score.parts[0]!)[0]?.fifths ?? 0
  return {
    ...score,
    parts: score.parts.map((part) => {
      const transposes = part.measures[0]?.items.some(
        (i) => i.kind === 'attributes' && i.other.some((x) => x.name === 'transpose'),
      )
      const fifths = transposes
        ? key.fifths + (startKeys(part)[0]?.fifths ?? 0) - first
        : key.fifths
      return correctPartKey(part, { ...key, fifths: Math.max(-7, Math.min(7, fifths)) })
    }),
  }
}

/** A direction (or what is in it) saying `bpm` quarters a minute where it
 * says a tempo, its metronome mark in its own beat unit. */
function retimed(x: XmlElement, bpm: number): XmlElement {
  if (x.name === 'sound')
    return x.attrs.tempo === undefined ? x : { ...x, attrs: { ...x.attrs, tempo: String(bpm) } }
  if (x.name === 'metronome' && child(x, 'per-minute')) {
    const type = (textOf(x, 'beat-unit') ?? 'quarter') as NoteType
    const unit = lengthTicks({
      type: type in TYPE_QUARTERS ? type : 'quarter',
      dots: elements(x, 'beat-unit-dot').length,
    })!
    const perMinute = String(Math.round((bpm * TICKS * 100) / unit) / 100)
    return {
      ...x,
      children: x.children.map((c) =>
        typeof c !== 'string' && c.name === 'per-minute' ? { ...c, children: [perMinute] } : c,
      ),
    }
  }
  let same = true
  const children = x.children.map((c) => {
    const next = typeof c === 'string' ? c : retimed(c, bpm)
    if (next !== c) same = false
    return next
  })
  return same ? x : { ...x, children }
}

/** The score with the tempo at its start corrected to `bpm` quarters a
 * minute: the marks there keep their words and beat unit; a score that
 * marks none gets a metronome mark. */
export function correctTempo(score: EditScore, bpm: number): EditScore {
  let marked = false
  const parts = score.parts.map((part) => ({
    ...part,
    measures: part.measures.map((m, i) => {
      if (i > 0) return m
      const items = m.items.map((item) => {
        if (item.kind !== 'placed' || item.tick > 0 || !['direction', 'sound'].includes(item.el.name))
          return item
        const next = retimed(item.el, bpm)
        if (next === item.el) return item
        marked = true
        return { ...item, el: next }
      })
      return { ...m, items }
    }),
  }))
  return marked ? { ...score, parts } : setTempo(score, { part: 0, measure: 0 }, bpm)
}

/** The score with its key, time and tempo corrected from measure 1. */
export function corrected(score: EditScore, { key, time, tempo }: Correction): EditScore {
  let s = score
  if (key) s = correctKey(s, key)
  if (time) s = setTime(s, 0, ...time)
  if (tempo) s = correctTempo(s, tempo)
  return s
}

/** How many measures added up in `before` and no longer do in `after` (the
 * same measures, corrected). */
export function measuresThrownOff(before: EditScore, after: EditScore): number {
  const off = (s: EditScore, i: number) =>
    s.parts.some((part) => measureOff({ ...s, parts: [part] }, i))
  return after.parts[0]!.measures.filter((_, i) => off(after, i) && !off(before, i)).length
}
