// Marks already on the score, selected and changed in select mode
// (DESIGN.md, Score editor › Marks): each mark read from the model with
// where it sits, and the edits on one mark: move, lengthen, flip, swap and
// delete. Each is a pure function of the score, so it reaches undo, redo,
// the draft and Save as one patch.
//
// Marks are what MusicXML writes them as: directions and chord symbols at a
// tick of a measure (dynamics, hairpins, pedal and octave lines, text,
// tempo), and children of a note's <notations> (slurs, articulations,
// fermatas, ornaments, fingering). A line's stop is found from its start.

import { withStarts } from './caret'
import { capacity, timesOf } from './fill'
import type { EditScore, Note, Placed } from './model'
import { withMeasure } from './ops'
import { placed, staffOf } from './range'
import { el, elements, textOf, type XmlElement } from './xml'

export type MarkFamily =
  | 'dynamic'
  | 'hairpin'
  | 'pedal'
  | 'octave'
  | 'text'
  | 'tempo'
  | 'chord'
  | 'slur'
  | 'articulation'
  | 'fermata'
  | 'ornament'
  | 'fingering'

/** Where a mark is written: an item of a measure, or a child of a note's
 * <notations> (in a group, or on its own), the nth of its name there. */
export type MarkRef =
  | { at: 'item'; part: number; measure: number; item: number }
  | {
      at: 'note'
      part: number
      note: string
      group?: 'articulations' | 'ornaments' | 'technical'
      name: string
      nth: number
    }

/** A place on the score: a measure and a tick of it. */
export interface Spot {
  measure: number
  tick: number
}

export interface Mark {
  ref: MarkRef
  family: MarkFamily
  /** what it is in its family: "mf", "crescendo", "staccato", "8va",
   * "trill-mark", a fingering's number, the words, the chord's name */
  symbol: string
  part: number
  /** the part's staff */
  staff: number
  measure: number
  tick: number
  /** a line's other end (a slur's, with its note) */
  end?: Spot & { note?: string }
  /** the note it is on, or a slur starts on */
  note?: string
  placement: 'above' | 'below'
}

// --- reading the marks

const LINES: Record<string, MarkFamily> = {
  wedge: 'hairpin',
  pedal: 'pedal',
  'octave-shift': 'octave',
}
const typesOf = (x: XmlElement) =>
  elements(x, 'direction-type').flatMap((d) => elements(d))
const isStop = (x: XmlElement) =>
  x.attrs.type === 'stop' || x.attrs.type === 'continue' || x.attrs.type === 'change'

/** A direction's or chord symbol's family and symbol, and for a line the
 * element that starts it. */
function itemMark(
  item: Placed,
): { family: MarkFamily; symbol: string; line?: XmlElement } | undefined {
  const x = item.el
  if (x.name === 'harmony') {
    const root = x.children.find((c) => typeof c !== 'string' && c.name === 'root') as
      | XmlElement
      | undefined
    const alter = Number(textOf(root, 'root-alter') ?? 0)
    const kind = elements(x, 'kind')[0]
    return {
      family: 'chord',
      symbol: `${textOf(root, 'root-step') ?? ''}${alter > 0 ? '♯' : alter < 0 ? '♭' : ''}${kind?.attrs.text ?? ''}`,
    }
  }
  if (x.name !== 'direction') return undefined
  const types = typesOf(x)
  const dynamics = types.find((t) => t.name === 'dynamics')
  if (dynamics) return { family: 'dynamic', symbol: elements(dynamics)[0]?.name ?? '' }
  for (const t of types) {
    const family = LINES[t.name]
    if (!family) continue
    if (isStop(t)) return undefined
    const symbol =
      t.name === 'wedge'
        ? (t.attrs.type ?? '')
        : t.name === 'pedal'
          ? 'pedal'
          : `${t.attrs.size === '15' ? '15m' : '8v'}${t.attrs.type === 'up' ? 'b' : 'a'}`
    return { family, symbol, line: t }
  }
  const words = types.filter((t) => t.name === 'words').map((t) => textOf(t)).join(' ')
  const metronome = types.find((t) => t.name === 'metronome')
  const tempo = elements(x, 'sound').some((s) => s.attrs.tempo !== undefined)
  if (metronome || tempo)
    return {
      family: 'tempo',
      symbol: words || `♩ = ${textOf(metronome, 'per-minute') ?? elements(x, 'sound')[0]?.attrs.tempo}`,
    }
  if (words) return { family: 'text', symbol: words }
  return undefined
}

const DEFAULT_BELOW = new Set<MarkFamily>(['dynamic', 'hairpin', 'pedal'])
const placementOf = (x: XmlElement | undefined, family: MarkFamily) =>
  x?.attrs.placement === 'above' || x?.attrs.placement === 'below'
    ? x.attrs.placement
    : DEFAULT_BELOW.has(family)
      ? 'below'
      : 'above'

/** Each note of a part with where it is, in playing order (measure by
 * measure, by tick). */
function notesOf(score: EditScore, part: number) {
  const out: (Spot & { note: Note; staff: number; event: number; voice: number })[] = []
  score.parts[part]!.measures.forEach((m, measure) => {
    const here: typeof out = []
    m.voices.forEach((v, voice) =>
      withStarts(v.events).forEach(({ event, start, index }) => {
        for (const note of event.notes)
          here.push({ measure, tick: start, note, staff: note.staff ?? v.staff, event: index, voice })
      }),
    )
    out.push(...here.sort((a, b) => a.tick - b.tick))
  })
  return out
}

/** Where a line that starts at a measure's item stops: the next stop of
 * its kind, number and staff. */
function lineStop(score: EditScore, part: number, measure: number, item: number) {
  const m = score.parts[part]!.measures[measure]!
  const start = m.items[item] as Placed
  const line = itemMark(start)?.line
  if (!line) return undefined
  const staff = staffOf(start)
  const number = line.attrs.number ?? '1'
  const measures = score.parts[part]!.measures
  for (let i = measure; i < measures.length; i++)
    for (const [k, x] of measures[i]!.items.entries()) {
      if (i === measure && (k === item || x.tick < start.tick)) continue
      if (x.kind !== 'placed' || x.el.name !== 'direction' || staffOf(x) !== staff) continue
      const stop = typesOf(x.el).find(
        (t) =>
          t.name === line.name &&
          t.attrs.type === 'stop' &&
          (t.attrs.number ?? '1') === number,
      )
      if (stop) return { measure: i, item: k, tick: x.tick }
    }
  return undefined
}

/** The note where a slur that starts on a note stops. */
function slurStop(score: EditScore, part: number, from: string, number: string) {
  const notes = notesOf(score, part)
  const at = notes.findIndex((n) => n.note.id === from)
  for (const n of notes.slice(at + 1))
    if (
      n.note.notations.some(
        (x) => x.name === 'slur' && x.attrs.type === 'stop' && (x.attrs.number ?? '1') === number,
      )
    )
      return n
  return undefined
}

const GROUPS = ['articulations', 'ornaments', 'technical'] as const
const GROUP_FAMILY: Record<(typeof GROUPS)[number], MarkFamily> = {
  articulations: 'articulation',
  ornaments: 'ornament',
  technical: 'fingering',
}

/** Every mark of the score, part by part, measure by measure. */
export function marksOf(score: EditScore): Mark[] {
  const out: Mark[] = []
  score.parts.forEach((p, part) => {
    p.measures.forEach((m, measure) =>
      m.items.forEach((item, k) => {
        if (item.kind !== 'placed') return
        const found = itemMark(item)
        if (!found) return
        const stop = found.line && lineStop(score, part, measure, k)
        out.push({
          ref: { at: 'item', part, measure, item: k },
          family: found.family,
          symbol: found.symbol,
          part,
          staff: staffOf(item),
          measure,
          tick: item.tick,
          ...(stop && { end: { measure: stop.measure, tick: stop.tick } }),
          placement: placementOf(item.el, found.family),
        })
      }),
    )
    for (const n of notesOf(score, part)) {
      if (!n.note.pitch) continue
      const seen = new Map<string, number>()
      const add = (x: XmlElement, family: MarkFamily, group?: (typeof GROUPS)[number]) => {
        const key = `${group}:${x.name}`
        const nth = seen.get(key) ?? 0
        seen.set(key, nth + 1)
        const slur = x.name === 'slur'
        const stop = slur ? slurStop(score, part, n.note.id, x.attrs.number ?? '1') : undefined
        out.push({
          ref: { at: 'note', part, note: n.note.id, ...(group && { group }), name: x.name, nth },
          family,
          symbol: family === 'fingering' ? (textOf(x) ?? '') : x.name,
          part,
          staff: n.staff,
          measure: n.measure,
          tick: n.tick,
          note: n.note.id,
          ...(stop && { end: { measure: stop.measure, tick: stop.tick, note: stop.note.id } }),
          placement:
            x.name === 'fermata'
              ? x.attrs.type === 'inverted'
                ? 'below'
                : 'above'
              : placementOf(x, family),
        })
      }
      for (const x of n.note.notations) {
        if (x.name === 'slur' && x.attrs.type === 'start') add(x, 'slur')
        else if (x.name === 'fermata') add(x, 'fermata')
        else
          for (const group of GROUPS)
            if (x.name === group)
              for (const y of elements(x))
                if (group !== 'technical' || y.name === 'fingering')
                  if (y.name !== 'accidental-mark') add(y, GROUP_FAMILY[group], group)
      }
    }
  })
  return out
}

/** The mark a reference points at, read again. */
export const markAt = (score: EditScore, ref: MarkRef) =>
  marksOf(score).find((m) => sameRef(m.ref, ref))

export const sameRef = (a: MarkRef, b: MarkRef) =>
  a.at === 'item' && b.at === 'item'
    ? a.part === b.part && a.measure === b.measure && a.item === b.item
    : a.at === 'note' &&
      b.at === 'note' &&
      a.part === b.part &&
      a.note === b.note &&
      a.group === b.group &&
      a.name === b.name &&
      a.nth === b.nth

// --- changing a mark where it is written

/** The score with an item of a measure changed (or, given undefined, taken
 * out). */
function withItem(
  score: EditScore,
  part: number,
  measure: number,
  item: number,
  change: (x: Placed) => Placed | undefined,
) {
  return withMeasure(score, part, measure, (m) => {
    const next = change(m.items[item] as Placed)
    const items = [...m.items]
    if (next) items[item] = next
    else items.splice(item, 1)
    return { ...m, items }
  })
}

/** The score with a note changed, wherever it is. */
function withNote(score: EditScore, part: number, id: string, change: (n: Note) => Note) {
  const at = notesOf(score, part).find((n) => n.note.id === id)
  if (!at) return score
  return withMeasure(score, part, at.measure, (m) => ({
    ...m,
    voices: m.voices.map((v, vi) =>
      vi !== at.voice
        ? v
        : {
            ...v,
            events: v.events.map((e, ei) =>
              ei !== at.event
                ? e
                : { ...e, notes: e.notes.map((n) => (n.id === id ? change(n) : n)) },
            ),
          },
    ),
  }))
}

/** A note's mark element changed (undefined: taken off); an emptied group
 * goes. */
function withNoteMark(
  n: Note,
  ref: Extract<MarkRef, { at: 'note' }>,
  change: (x: XmlElement) => XmlElement | undefined,
): Note {
  const edit = (list: XmlElement[]) => {
    let k = -1
    return list.flatMap((x) => {
      if (x.name !== ref.name || ++k !== ref.nth) return [x]
      const next = change(x)
      return next ? [next] : []
    })
  }
  if (!ref.group) {
    // a slur's nth start, a fermata's nth
    let k = -1
    return {
      ...n,
      notations: n.notations.flatMap((x) => {
        if (x.name !== ref.name || (ref.name === 'slur' && x.attrs.type !== 'start') || ++k !== ref.nth)
          return [x]
        const next = change(x)
        return next ? [next] : []
      }),
    }
  }
  return {
    ...n,
    notations: n.notations.flatMap((x) => {
      if (x.name !== ref.group) return [x]
      const inner = edit(elements(x))
      return inner.length ? [{ ...x, children: inner }] : []
    }),
  }
}

/** A note's mark element, as written. */
function noteMarkEl(n: Note, ref: Extract<MarkRef, { at: 'note' }>) {
  const list = ref.group
    ? n.notations.filter((x) => x.name === ref.group).flatMap((x) => elements(x))
    : n.notations.filter((x) => x.name === ref.name && (x.name !== 'slur' || x.attrs.type === 'start'))
  return list.filter((x) => x.name === ref.name)[ref.nth]
}

/** A mark element put on a note: in its group (made when it has none), or
 * on its own. */
function putOn(n: Note, x: XmlElement, group?: string): Note {
  if (!group) return { ...n, notations: [...n.notations, x] }
  const at = n.notations.findIndex((y) => y.name === group)
  if (at < 0) return { ...n, notations: [el(group, {}, [x]), ...n.notations] }
  const notations = [...n.notations]
  const holder = notations[at]!
  notations[at] = { ...holder, children: [...elements(holder), x] }
  return { ...n, notations }
}

const noteOf = (score: EditScore, part: number, id: string) =>
  notesOf(score, part).find((n) => n.note.id === id)?.note

/** The slur stop on a note, of a number, taken off or changed. */
const withSlurStop = (n: Note, number: string, change: (x: XmlElement) => XmlElement | undefined) => ({
  ...n,
  notations: n.notations.flatMap((x) => {
    if (x.name !== 'slur' || x.attrs.type !== 'stop' || (x.attrs.number ?? '1') !== number) return [x]
    const next = change(x)
    return next ? [next] : []
  }),
})

// --- the edits

/** The mark taken off the score; a line's stop goes with its start. */
export function deleteMark(score: EditScore, mark: Mark): EditScore {
  const r = mark.ref
  if (r.at === 'item') {
    const stop = lineStop(score, r.part, r.measure, r.item)
    let s = score
    // the later of the two first, so the other's index holds
    if (stop && (stop.measure > r.measure || stop.item > r.item))
      s = withItem(s, r.part, stop.measure, stop.item, () => undefined)
    s = withItem(s, r.part, r.measure, r.item, () => undefined)
    if (stop && !(stop.measure > r.measure || stop.item > r.item))
      s = withItem(s, r.part, stop.measure, stop.item, () => undefined)
    return s
  }
  const number = r.name === 'slur' ? (noteMarkEl(noteOf(score, r.part, r.note)!, r)?.attrs.number ?? '1') : ''
  let s = withNote(score, r.part, r.note, (n) => withNoteMark(n, r, () => undefined))
  if (mark.end?.note) s = withNote(s, r.part, mark.end.note, (n) => withSlurStop(n, number, () => undefined))
  return s
}

const flipped = (p: 'above' | 'below') => (p === 'above' ? 'below' : 'above')

/** The mark drawn on the other side of the staff (a fermata turned
 * over). */
export function flipMark(score: EditScore, mark: Mark): EditScore {
  const r = mark.ref
  const placement = flipped(mark.placement)
  if (r.at === 'item')
    return withItem(score, r.part, r.measure, r.item, (x) => ({
      ...x,
      el: { ...x.el, attrs: { ...x.el.attrs, placement } },
    }))
  return withNote(score, r.part, r.note, (n) =>
    withNoteMark(n, r, (x) =>
      x.name === 'fermata'
        ? { ...x, attrs: { ...x.attrs, type: placement === 'below' ? 'inverted' : 'upright' } }
        : { ...x, attrs: { ...x.attrs, placement } },
    ),
  )
}

/** The mark changed to another of its family: a dynamic (mf → f), a
 * hairpin (crescendo ↔ diminuendo), an articulation, an octave line
 * (8va ↔ 8vb). A note that has the new articulation already loses the
 * old one. */
export function swapMark(score: EditScore, mark: Mark, symbol: string): EditScore {
  const r = mark.ref
  if (symbol === mark.symbol) return score
  if (r.at === 'item') {
    const change = (t: XmlElement): XmlElement => {
      if (mark.family === 'dynamic' && t.name === 'dynamics') return { ...t, children: [el(symbol)] }
      if (mark.family === 'hairpin' && t.name === 'wedge') return { ...t, attrs: { ...t.attrs, type: symbol } }
      if (mark.family === 'octave' && t.name === 'octave-shift' && !isStop(t))
        return { ...t, attrs: { ...t.attrs, type: symbol.endsWith('b') ? 'up' : 'down' } }
      return t
    }
    if (!['dynamic', 'hairpin', 'octave'].includes(mark.family)) return score
    return withItem(score, r.part, r.measure, r.item, (x) => ({
      ...x,
      el: {
        ...x.el,
        ...(mark.family === 'octave' && {
          attrs: { ...x.el.attrs, placement: symbol.endsWith('b') ? 'below' : 'above' },
        }),
        children: x.el.children.map((c) =>
          typeof c !== 'string' && c.name === 'direction-type'
            ? { ...c, children: c.children.map((t) => (typeof t === 'string' ? t : change(t))) }
            : c,
        ),
      },
    }))
  }
  if (mark.family !== 'articulation') return score
  return withNote(score, r.part, r.note, (n) => {
    const has = noteMarkEl(n, { ...r, name: symbol, nth: 0 })
    return withNoteMark(n, r, (x) => (has ? undefined : { ...x, name: symbol }))
  })
}

// --- moving: places as ticks from the start of the part

/** Where each measure of a part starts, counted in ticks. */
function starts(score: EditScore, part: number) {
  const p = score.parts[part]!
  const times = timesOf(p)
  const out: number[] = []
  let at = 0
  p.measures.forEach((m, i) => {
    out.push(at)
    at += capacity(m, times[i]!)
  })
  return { at: out, end: at }
}
const along = (score: EditScore, part: number, spot: Spot) =>
  starts(score, part).at[spot.measure]! + spot.tick
/** A count of ticks from the part's start as a spot: the measure it falls
 * in (the end of the last, past it). */
function spotAt(score: EditScore, part: number, ticks: number): Spot {
  const { at, end } = starts(score, part)
  const t = Math.max(0, Math.min(ticks, end))
  let measure = 0
  while (measure + 1 < at.length && at[measure + 1]! <= t) measure++
  // a line's stop at the very end stays at the end of the last measure
  return { measure, tick: t - at[measure]! }
}

/** The pitched note (a chord's first) starting at a spot on a staff, in
 * the first voice that has one there. */
function noteAtSpot(score: EditScore, part: number, staff: number, spot: Spot) {
  return notesOf(score, part).find(
    (n) =>
      n.measure === spot.measure &&
      n.tick === spot.tick &&
      n.staff === staff &&
      n.note.pitch &&
      score.parts[part]!.measures[n.measure]!.voices[n.voice]!.events[n.event]!.ticks > 0 &&
      score.parts[part]!.measures[n.measure]!.voices[n.voice]!.events[n.event]!.notes[0] === n.note,
  )
}

/** The last pitched note on a staff starting at or before a spot (and
 * after `after`). */
function noteUpTo(score: EditScore, part: number, staff: number, ticks: number, after: number) {
  let found: ReturnType<typeof noteAtSpot>
  for (const n of notesOf(score, part)) {
    const t = along(score, part, n)
    if (t <= after || t > ticks || n.staff !== staff || !n.note.pitch) continue
    if (noteAtSpot(score, part, staff, n)?.note.id === n.note.id) found = n
  }
  return found
}

/** An item moved to a spot of its measure's part, on its own staff. */
function moveItem(score: EditScore, part: number, from: { measure: number; item: number }, to: Spot) {
  const x = score.parts[part]!.measures[from.measure]!.items[from.item] as Placed
  const s = withItem(score, part, from.measure, from.item, () => undefined)
  return withMeasure(s, part, to.measure, (m) => placed(m, to.tick, x.el))
}

/** The mark moved to a spot on its staff: a direction there, a note mark
 * onto the note starting there (a slur's end moves as far), a line with
 * its stop as far. A spot with no note for a note mark leaves the score
 * as it is. */
export function moveMark(score: EditScore, mark: Mark, to: Spot): EditScore {
  const r = mark.ref
  if (to.measure === mark.measure && to.tick === mark.tick) return score
  if (r.at === 'item') {
    const stop = lineStop(score, r.part, r.measure, r.item)
    if (!stop) return moveItem(score, r.part, r, to)
    const shift = along(score, r.part, to) - along(score, r.part, mark)
    const end = spotAt(score, r.part, along(score, r.part, stop) + shift)
    // the stop moves first (it is later), then the start
    let s = moveItem(score, r.part, stop, end)
    const start = s.parts[r.part]!.measures[r.measure]!.items.findIndex(
      (x) => x === score.parts[r.part]!.measures[r.measure]!.items[r.item],
    )
    s = moveItem(s, r.part, { measure: r.measure, item: start }, to)
    return s
  }
  const target = noteAtSpot(score, r.part, mark.staff, to)
  if (!target || target.note.id === r.note) return score
  const old = noteOf(score, r.part, r.note)!
  const x = noteMarkEl(old, r)!
  let s = withNote(score, r.part, r.note, (n) => withNoteMark(n, r, () => undefined))
  s = withNote(s, r.part, target.note.id, (n) => putOn(n, x, r.group))
  if (mark.end?.note) {
    const number = x.attrs.number ?? '1'
    const shift = along(score, r.part, to) - along(score, r.part, mark)
    const end = noteUpTo(s, r.part, notesOf(s, r.part).find((n) => n.note.id === mark.end!.note)!.staff, along(score, r.part, mark.end) + shift, along(s, r.part, to))
    if (!end) return score
    let stop: XmlElement | undefined
    s = withNote(s, r.part, mark.end.note, (n) =>
      withSlurStop(n, number, (y) => {
        stop = y
        return undefined
      }),
    )
    s = withNote(s, r.part, end.note.id, (n) => putOn(n, stop!))
  }
  return s
}

/** One end of a line moved to a spot (the start, or the stop): a
 * direction's to the spot, a slur's onto the note starting there on the
 * staff of that end. The line keeps its start before its stop; a move that
 * would cross them leaves the score as it is. */
export function resizeMark(
  score: EditScore,
  mark: Mark,
  end: 'start' | 'stop',
  to: Spot,
): EditScore {
  const r = mark.ref
  if (!mark.end) return score
  const startAt = end === 'start' ? along(score, mark.part, to) : along(score, mark.part, mark)
  const stopAt = end === 'stop' ? along(score, mark.part, to) : along(score, mark.part, mark.end)
  if (startAt >= stopAt) return score
  if (r.at === 'item') {
    if (end === 'start') return moveItem(score, r.part, r, to)
    const stop = lineStop(score, r.part, r.measure, r.item)!
    return moveItem(score, r.part, stop, to)
  }
  if (end === 'start') {
    // the slur's start moves alone
    const target = noteAtSpot(score, r.part, mark.staff, to)
    if (!target) return score
    const x = noteMarkEl(noteOf(score, r.part, r.note)!, r)!
    const s = withNote(score, r.part, r.note, (n) => withNoteMark(n, r, () => undefined))
    return withNote(s, r.part, target.note.id, (n) => putOn(n, x))
  }
  const from = notesOf(score, r.part).find((n) => n.note.id === mark.end!.note)!
  const target = noteAtSpot(score, r.part, from.staff, to)
  if (!target) return score
  const number = noteMarkEl(noteOf(score, r.part, r.note)!, r)?.attrs.number ?? '1'
  let stop: XmlElement | undefined
  let s = withNote(score, r.part, from.note.id, (n) =>
    withSlurStop(n, number, (y) => {
      stop = y
      return undefined
    }),
  )
  s = withNote(s, r.part, target.note.id, (n) => putOn(n, stop!))
  return s
}
