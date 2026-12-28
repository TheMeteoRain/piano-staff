import {
  TICKS,
  type Attributes,
  type EditMeasure,
  type EditPart,
  type EditScore,
  type Event,
  type Length,
  type Note,
  type NoteType,
  type Step,
  type Voice,
} from './model'
import { child, elements, parseXml, textOf, type XmlElement } from './xml'

const num = (text: string | undefined) =>
  text === undefined || text === '' ? undefined : Number(text)

const without = (attrs: Record<string, string>, name: string) => {
  const { [name]: _, ...rest } = attrs
  return rest
}

// children of <note> the model reads; any other child goes to `extra`
const NOTE_READ = new Set([
  'grace',
  'cue',
  'chord',
  'pitch',
  'rest',
  'duration',
  'tie',
  'voice',
  'type',
  'dot',
  'accidental',
  'time-modification',
  'stem',
  'staff',
  'beam',
  'notations',
  'lyric',
])

function readLength(note: XmlElement): Length {
  const length: Length = {
    type: textOf(note, 'type') as NoteType | undefined,
    dots: elements(note, 'dot').length,
  }
  if (!length.type) delete length.type
  const mod = child(note, 'time-modification')
  if (mod) {
    length.tuplet = {
      actual: Number(textOf(mod, 'actual-notes')),
      normal: Number(textOf(mod, 'normal-notes')),
    }
    const normalType = textOf(mod, 'normal-type') as NoteType | undefined
    if (normalType) length.tuplet.normalType = normalType
    const normalDots = elements(mod, 'normal-dot').length
    if (normalDots) length.tuplet.normalDots = normalDots
  }
  return length
}

function readAttributes(el: XmlElement, tick: number): Attributes {
  const item: Attributes = {
    kind: 'attributes',
    tick,
    keys: [],
    times: [],
    clefs: [],
    other: [],
  }
  for (const c of elements(el)) {
    if (c.name === 'divisions') continue
    const number = num(c.attrs.number)
    const attrs = without(c.attrs, 'number')
    if (c.name === 'key' && child(c, 'fifths')) {
      item.keys.push({
        fifths: Number(textOf(c, 'fifths')),
        ...(child(c, 'mode') && { mode: textOf(c, 'mode') }),
        ...(number && { number }),
        attrs,
      })
    } else if (
      c.name === 'time' &&
      elements(c, 'beats').length === 1 &&
      elements(c).length === 2
    ) {
      item.times.push({
        beats: textOf(c, 'beats')!,
        beatType: textOf(c, 'beat-type')!,
        attrs: c.attrs,
      })
    } else if (c.name === 'staves') {
      item.staves = Number(textOf(c))
    } else if (c.name === 'clef' && child(c, 'sign')) {
      item.clefs.push({
        sign: textOf(c, 'sign')!,
        ...(child(c, 'line') && { line: Number(textOf(c, 'line')) }),
        ...(child(c, 'clef-octave-change') && {
          octaveChange: Number(textOf(c, 'clef-octave-change')),
        }),
        ...(number && { number }),
        attrs,
      })
    } else item.other.push(c)
  }
  return item
}

/** A measure child with its <offset> (and a figured bass's <duration>)
 * counted in ticks instead of the score's divisions. */
function inTicks(el: XmlElement, divisions: number): XmlElement {
  const scaled = (name: string) =>
    name === 'offset' || (name === 'duration' && el.name === 'figured-bass')
  if (!el.children.some((c) => typeof c !== 'string' && scaled(c.name)))
    return el
  return {
    ...el,
    children: el.children.map((c) =>
      typeof c !== 'string' && scaled(c.name)
        ? {
            ...c,
            children: [
              String(Math.round((Number(textOf(c)) * TICKS) / divisions)),
            ],
          }
        : c,
    ),
  }
}

/** Reads ids that a score already has, and makes the missing ones from where
 * the element is, never repeating one. */
function idMaker(root: XmlElement) {
  const taken = new Set<string>()
  const walk = (e: XmlElement) => {
    if (e.attrs.id) taken.add(e.attrs.id)
    elements(e).forEach(walk)
  }
  walk(root)
  const given = new Set<string>()
  return (incoming: string | undefined, base: string) => {
    let id = incoming && !given.has(incoming) ? incoming : base
    for (let i = 2; given.has(id) || (id !== incoming && taken.has(id)); i++)
      id = `${base}_${i}`
    given.add(id)
    return id
  }
}

function readMeasure(
  el: XmlElement,
  id: string,
  noteId: (incoming: string | undefined, n: number) => string,
  divisions: { value: number },
): EditMeasure {
  const measure: EditMeasure = {
    id,
    attrs: without(el.attrs, 'id'),
    barlines: [],
    items: [],
    voices: [],
  }
  const length = (d: XmlElement) =>
    (Number(textOf(d, 'duration')) * TICKS) / divisions.value
  // where the music is, before rounding: ticks are rounded from it, so
  // lengths that aren't whole ticks still add up to the bar
  let exact = 0
  const ticks = (d: XmlElement) => Math.round(exact + length(d)) - cursor
  // the voice entry notes of each voice number go to
  const current = new Map<string, Voice>()
  const end = (v: Voice) => v.events.reduce((s, e) => s + e.ticks, 0)
  const voiceAt = (name: string, staff: number, tick: number) => {
    let v = current.get(name)
    // music overlapping what the voice already holds starts a new entry
    if (!v || end(v) > tick) {
      v = { staff, voice: name, events: [] }
      measure.voices.push(v)
      current.set(name, v)
    }
    const gap = tick - end(v)
    if (gap > 0)
      v.events.push({
        ticks: gap,
        length: { dots: 0 },
        notes: [],
        beams: [],
        lyrics: [],
      })
    return v
  }
  let cursor = 0
  let notes = 0
  let last: { event: Event; voice: Voice; tick: number } | undefined
  for (const c of elements(el)) {
    switch (c.name) {
      case 'attributes': {
        const d = num(textOf(c, 'divisions'))
        if (d) divisions.value = d
        const item = readAttributes(c, cursor)
        if (
          item.keys.length ||
          item.times.length ||
          item.clefs.length ||
          item.staves ||
          item.other.length
        )
          measure.items.push(item)
        break
      }
      case 'backup':
        exact = Math.max(0, exact - length(c))
        cursor = Math.round(exact)
        break
      case 'forward': {
        // a forward without a voice continues the voice just written
        const name = textOf(c, 'voice') ?? last?.voice.voice
        const v = name === undefined ? undefined : current.get(name)
        if (name !== undefined && (v ? end(v) === cursor : cursor === 0)) {
          const voice = voiceAt(name, num(textOf(c, 'staff')) ?? 1, cursor)
          voice.events.push({
            ticks: ticks(c),
            length: { dots: 0 },
            notes: [],
            beams: [],
            lyrics: [],
          })
        }
        exact += length(c)
        cursor = Math.round(exact)
        break
      }
      case 'print':
        if (!measure.print && cursor === 0 && !measure.voices.length)
          measure.print = c
        else measure.items.push({ kind: 'placed', tick: cursor, el: c })
        break
      case 'barline':
        measure.barlines.push(c)
        break
      case 'note': {
        const staff = num(textOf(c, 'staff')) ?? 1
        const note: Note = {
          id: noteId(c.attrs.id, ++notes),
          notations: elements(c, 'notations').flatMap((n) => elements(n)),
          attrs: without(c.attrs, 'id'),
          extra: elements(c).filter((x) => !NOTE_READ.has(x.name)),
        }
        const pitch = child(c, 'pitch')
        if (pitch) {
          note.pitch = {
            step: textOf(pitch, 'step') as Step,
            octave: Number(textOf(pitch, 'octave')),
          }
          const alter = num(textOf(pitch, 'alter'))
          if (alter) note.pitch.alter = alter
        }
        const rest = child(c, 'rest')
        if (rest) {
          note.rest = {}
          if (rest.attrs.measure === 'yes') note.rest.measure = true
          const step = textOf(rest, 'display-step') as Step | undefined
          if (step) note.rest.displayStep = step
          const octave = num(textOf(rest, 'display-octave'))
          if (octave !== undefined) note.rest.displayOctave = octave
        }
        for (const tie of elements(c, 'tie')) {
          if (tie.attrs.type === 'start') note.tieStart = true
          if (tie.attrs.type === 'stop') note.tieStop = true
        }
        const accidental = child(c, 'accidental')
        if (accidental) note.accidental = accidental
        if (child(c, 'chord') && last) {
          if (staff !== last.voice.staff) note.staff = staff
          last.event.notes.push(note)
          last.event.lyrics.push(...elements(c, 'lyric'))
          break
        }
        const grace = child(c, 'grace')
        const event: Event = {
          ticks: grace ? 0 : ticks(c),
          length: readLength(c),
          notes: [note],
          beams: elements(c, 'beam'),
          lyrics: elements(c, 'lyric'),
        }
        if (grace) event.grace = grace.attrs
        if (child(c, 'cue')) event.cue = true
        const stem = child(c, 'stem')
        if (stem) event.stem = stem
        const voice = voiceAt(textOf(c, 'voice') ?? '1', staff, cursor)
        if (staff !== voice.staff) note.staff = staff
        voice.events.push(event)
        last = { event, voice, tick: cursor }
        if (!grace) exact += length(c)
        cursor = Math.round(exact)
        break
      }
      default:
        measure.items.push({
          kind: 'placed',
          tick: cursor,
          el: inTicks(c, divisions.value),
        })
    }
  }
  return measure
}

/** Reads a <measure> written by writeMeasureXml: its divisions are TICKS
 * and every note has its id. */
export function readMeasureXml(source: string): EditMeasure {
  const el = parseXml(source)
  const id = el.attrs.id ?? ''
  return readMeasure(el, id, (incoming, n) => incoming ?? `${id}n${n}`, {
    value: TICKS,
  })
}

/** Reads a partwise MusicXML document into the editor's model. Every
 * measure, note and rest gets an id: its own `id` attribute, or one made
 * from where it is ("m3", "m3n2", "p2m3n2"). */
export function readMusicXml(source: string): EditScore {
  const root = parseXml(source)
  if (root.name !== 'score-partwise')
    throw new Error(`Only partwise MusicXML can be edited, not <${root.name}>`)
  const makeId = idMaker(root)
  const parts = elements(root, 'part')
  const score: EditScore = {
    header: elements(root).filter((e) => e.name !== 'part'),
    parts: parts.map((p, pi): EditPart => {
      const divisions = { value: 1 }
      return {
        id: p.attrs.id ?? `P${pi + 1}`,
        measures: elements(p, 'measure').map((m, mi) => {
          const id = makeId(m.attrs.id, `${pi ? `p${pi + 1}` : ''}m${mi + 1}`)
          return readMeasure(
            m,
            id,
            (incoming, n) => makeId(incoming, `${id}n${n}`),
            divisions,
          )
        }),
      }
    }),
  }
  return score
}
