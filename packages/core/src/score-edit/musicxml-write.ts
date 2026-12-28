import {
  TICKS,
  countedMeasure,
  itemStaff,
  partStaves,
  type Attributes,
  type EditMeasure,
  type EditPart,
  type EditScore,
  type Event,
  type Item,
  type Voice,
} from './model'
import { el, serializeXml, type XmlElement, type XmlNode } from './xml'

const text = (name: string, value: string | number, attrs = {}) =>
  el(name, attrs, [String(value)])

// the order of <note>'s children in the MusicXML schema
const NOTE_ORDER = [
  'grace',
  'cue',
  'chord',
  'pitch',
  'unpitched',
  'rest',
  'duration',
  'tie',
  'instrument',
  'footnote',
  'level',
  'voice',
  'type',
  'dot',
  'accidental',
  'time-modification',
  'stem',
  'notehead',
  'notehead-text',
  'staff',
  'beam',
  'notations',
  'lyric',
  'play',
  'listen',
]
// the order of <attributes>' children
const ATTRIBUTES_ORDER = [
  'footnote',
  'level',
  'divisions',
  'key',
  'time',
  'staves',
  'part-symbol',
  'instruments',
  'clef',
  'staff-details',
  'transpose',
  'for-part',
  'directive',
  'measure-style',
]

const inOrder = (order: string[], children: XmlElement[]) =>
  children
    .map((c, i) => [order.indexOf(c.name), i, c] as const)
    .sort(
      ([a, i], [b, j]) =>
        (a < 0 ? order.length : a) - (b < 0 ? order.length : b) || i - j,
    )
    .map(([, , c]) => c)

/** Whether a measure child's element counts ticks: an <offset>, and a figured
 * bass's <duration>. */
const counts = (parent: XmlElement, c: XmlNode): c is XmlElement =>
  typeof c !== 'string' &&
  (c.name === 'offset' ||
    (c.name === 'duration' && parent.name === 'figured-bass'))

/** A placed element with its ticks written in `unit`s. */
const inUnits = (placed: XmlElement, unit: number): XmlElement =>
  unit === 1 || !placed.children.some((c) => counts(placed, c))
    ? placed
    : {
        ...placed,
        children: placed.children.map((c) =>
          counts(placed, c)
            ? { ...c, children: [String(Number(c.children.join('')) / unit)] }
            : c,
        ),
      }

/** The most ticks that everything in a part is a whole number of. */
function unitOf(part: EditPart): number {
  let unit = TICKS
  const take = (ticks: number) => {
    for (let n = Math.abs(ticks); n; ) [unit, n] = [n, unit % n]
  }
  for (const m of part.measures) {
    for (const v of m.voices) for (const e of v.events) take(e.ticks)
    for (const item of m.items) {
      take(item.tick)
      if (item.kind === 'placed')
        for (const c of item.el.children)
          if (counts(item.el, c)) take(Number(c.children.join('')))
    }
  }
  return unit
}

function attributesElement(item: Attributes, divisions?: number): XmlElement {
  const numbered = (attrs: Record<string, string>, n?: number) =>
    n ? { number: String(n), ...attrs } : attrs
  const children: XmlElement[] = [
    ...(divisions ? [text('divisions', divisions)] : []),
    ...item.keys.map((k) =>
      el('key', numbered(k.attrs, k.number), [
        text('fifths', k.fifths),
        ...(k.mode !== undefined ? [text('mode', k.mode)] : []),
      ]),
    ),
    ...item.times.map((t) =>
      el('time', t.attrs, [
        text('beats', t.beats),
        text('beat-type', t.beatType),
      ]),
    ),
    ...(item.staves ? [text('staves', item.staves)] : []),
    ...item.clefs.map((c) =>
      el('clef', numbered(c.attrs, c.number), [
        text('sign', c.sign),
        ...(c.line !== undefined ? [text('line', c.line)] : []),
        ...(c.octaveChange !== undefined
          ? [text('clef-octave-change', c.octaveChange)]
          : []),
      ]),
    ),
    ...item.other,
  ]
  return el('attributes', {}, inOrder(ATTRIBUTES_ORDER, children))
}

function noteElements(
  event: Event,
  voice: Voice,
  multiStaff: boolean,
  unit: number,
): XmlElement[] {
  if (event.notes.length === 0)
    return [
      el('forward', {}, [
        text('duration', event.ticks / unit),
        text('voice', voice.voice),
        ...(multiStaff ? [text('staff', voice.staff)] : []),
      ]),
    ]
  const { length } = event
  return event.notes.map((note, k) => {
    const children: XmlElement[] = [...note.extra]
    if (event.grace) children.push(el('grace', event.grace))
    if (event.cue) children.push(el('cue'))
    if (k > 0) children.push(el('chord'))
    if (note.pitch)
      children.push(
        el('pitch', {}, [
          text('step', note.pitch.step),
          ...(note.pitch.alter ? [text('alter', note.pitch.alter)] : []),
          text('octave', note.pitch.octave),
        ]),
      )
    if (note.rest) {
      const r = note.rest
      children.push(
        el('rest', r.measure ? { measure: 'yes' } : {}, [
          ...(r.displayStep ? [text('display-step', r.displayStep)] : []),
          ...(r.displayOctave !== undefined
            ? [text('display-octave', r.displayOctave)]
            : []),
        ]),
      )
    }
    if (!event.grace) children.push(text('duration', event.ticks / unit))
    if (note.tieStop) children.push(el('tie', { type: 'stop' }))
    if (note.tieStart) children.push(el('tie', { type: 'start' }))
    children.push(text('voice', voice.voice))
    if (length.type) children.push(text('type', length.type))
    for (let d = 0; d < length.dots; d++) children.push(el('dot'))
    if (note.accidental) children.push(note.accidental)
    const t = length.tuplet
    if (t)
      children.push(
        el('time-modification', {}, [
          text('actual-notes', t.actual),
          text('normal-notes', t.normal),
          ...(t.normalType ? [text('normal-type', t.normalType)] : []),
          ...Array.from({ length: t.normalDots ?? 0 }, () => el('normal-dot')),
        ]),
      )
    if (k === 0 && event.stem) children.push(event.stem)
    if (multiStaff) children.push(text('staff', note.staff ?? voice.staff))
    if (k === 0) children.push(...event.beams)
    if (note.notations.length)
      children.push(el('notations', {}, note.notations))
    if (k === 0) children.push(...event.lyrics)
    return el(
      'note',
      { id: note.id, ...note.attrs },
      inOrder(NOTE_ORDER, children),
    )
  })
}

function measureElement(
  measure: EditMeasure,
  first: boolean,
  multiStaff: boolean,
  unit = 1,
): XmlElement {
  const out: XmlNode[] = []
  if (measure.print) out.push(measure.print)
  out.push(...measure.barlines.filter((b) => b.attrs.location === 'left'))
  const { items } = measure
  const write = (item: Item, divisions?: number) =>
    out.push(
      item.kind === 'attributes'
        ? attributesElement(item, divisions)
        : inUnits(item.el, unit),
    )
  // the divisions go into the part's first <attributes>, or one of their own
  const done = new Set<Item>()
  if (first) {
    const head = items[0]
    if (head?.kind === 'attributes' && head.tick === 0) {
      write(head, TICKS / unit)
      done.add(head)
    } else out.push(el('attributes', {}, [text('divisions', TICKS / unit)]))
  }

  let cursor = 0
  const moveTo = (tick: number) => {
    if (tick < cursor)
      out.push(el('backup', {}, [text('duration', (cursor - tick) / unit)]))
    if (tick > cursor)
      out.push(el('forward', {}, [text('duration', (tick - cursor) / unit)]))
    cursor = tick
  }
  const starts = measure.voices.map((v) => {
    let tick = 0
    return new Set([0, ...v.events.map((e) => (tick += e.ticks))])
  })
  // each item is written with the first voice on its staff (or of all) that
  // has an event starting or ending there: a <backup> and <forward> between
  // two notes of a voice make Verovio time them wrong. With none, before the
  // first event of its staff's first voice that starts after it
  const voiceOf = (item: Item) => {
    const staff = itemStaff(item)
    const on = (v: Voice) => v.staff === staff
    const from = measure.voices.some(on) ? on : () => true
    const i = measure.voices.findIndex(
      (v, k) => from(v) && starts[k]!.has(item.tick),
    )
    return i < 0 ? Math.max(0, measure.voices.findIndex(from)) : i
  }
  const flush = (voice: number, upTo: number) => {
    for (const item of items)
      if (!done.has(item) && voiceOf(item) === voice && item.tick <= upTo) {
        moveTo(item.tick)
        write(item)
        done.add(item)
      }
  }
  measure.voices.forEach((voice, v) => {
    let tick = 0
    for (const event of voice.events) {
      flush(v, tick)
      moveTo(tick)
      out.push(...noteElements(event, voice, multiStaff, unit))
      tick += event.ticks
      cursor = tick
    }
  })
  for (const item of items)
    if (!done.has(item)) {
      moveTo(item.tick)
      write(item)
    }
  out.push(...measure.barlines.filter((b) => b.attrs.location !== 'left'))
  const { number, ...attrs } = measure.attrs
  return el(
    'measure',
    { id: measure.id, ...(number !== undefined && { number }), ...attrs },
    out,
  )
}

/** One measure as a MusicXML <measure> element, with its id and the staff
 * of every note, as a patch holds it: without its number when it counts in
 * the numbering, so measures numbered again after an insert or a delete
 * read the same (numberedFrom gives them their numbers). */
export function writeMeasureXml(measure: EditMeasure) {
  const { number: _, ...unnumbered } = measure.attrs
  const attrs = countedMeasure(measure) ? unnumbered : measure.attrs
  return serializeXml(measureElement({ ...measure, attrs }, false, true))
}

/** The score as MusicXML 4.0 partwise, with `id` on every measure, note and
 * rest, and divisions as small as each part's lengths allow. Writing what readMusicXml read of this
 * output gives the same text. */
export function writeMusicXml(score: EditScore): string {
  const root = el('score-partwise', { version: '4.0' }, [
    ...score.header,
    ...score.parts.map((part) => {
      const multiStaff = partStaves(part) > 1
      const unit = unitOf(part)
      return el(
        'part',
        { id: part.id },
        part.measures.map((m, i) => measureElement(m, i === 0, multiStaff, unit)),
      )
    }),
  ])
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
${serializeXml(root)}
`
}
