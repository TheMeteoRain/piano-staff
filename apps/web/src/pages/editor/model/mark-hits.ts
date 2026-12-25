// The marks on the engraving mapped to the marks of the model (DESIGN.md,
// Score editor › Marks), so a click on one selects it and the selected one
// is drawn in the accent. Verovio keeps no MusicXML ids for directions
// (ARCHITECTURE.md, Score editor: engine findings), so a direction is found
// by its measure, staff and beat, and a mark on a note by its note: the
// engraving carries `staff`, `tstamp`, `startid` and `artic` as data
// attributes (engine, engrave).

import {
  TICKS,
  marksOf,
  sameRef,
  scoreStaff,
  timesOf,
  type EditScore,
  type Mark,
  type MarkFamily,
  type MarkRef,
} from '@piano-staff/core/score-edit'
import { SHEET_MARKS } from '@/widgets/score-sheet'

/** A mark as engraved: its element, class and what Verovio says of it. */
export interface DrawnMark {
  id: string
  cls: string
  /** the measure's element id */
  bar: string
  /** the staff as engraved */
  staff?: number
  /** the beat it is at (1 the measure's start) */
  tstamp?: number
  /** the note it starts on */
  startid?: string
  /** a pedal's down (Ped.) or up (its release) */
  dir?: string
  /** an articulation's MEI name, and the note it is drawn with */
  artic?: string
  note?: string
}

const AT_BEAT: Record<string, MarkFamily> = {
  dynam: 'dynamic',
  hairpin: 'hairpin',
  dir: 'text',
  tempo: 'tempo',
  harm: 'chord',
  pedal: 'pedal',
}
const ON_NOTE: Record<string, MarkFamily> = {
  slur: 'slur',
  fing: 'fingering',
  trill: 'ornament',
  mordent: 'ornament',
  turn: 'ornament',
  fermata: 'fermata',
  artic: 'articulation',
}
// MEI's articulation names, as MusicXML writes them
const ARTICS: Record<string, string> = {
  stacc: 'staccato',
  ten: 'tenuto',
  acc: 'accent',
  marc: 'strong-accent',
  stacciss: 'staccatissimo',
  spicc: 'spiccato',
}

/** Each engraved mark's element id mapped to its mark in the model; marks
 * the model has no match for are left out. A pedal's release maps to its
 * pedal. */
export function matchMarks(score: EditScore, drawn: DrawnMark[]): Map<string, Mark> {
  const marks = marksOf(score)
  const used = new Set<Mark>()
  const out = new Map<string, Mark>()
  const ids = score.parts.map((p) => new Map(p.measures.map((m, i) => [m.id, i])))
  const beatOf = (part: number, measure: number, tick: number) => {
    const time = timesOf(score.parts[part]!)[measure]!
    return tick / ((4 / Number(time.beatType)) * TICKS) + 1
  }
  const take = (d: DrawnMark, m: Mark | undefined) => {
    if (!m) return
    used.add(m)
    out.set(d.id, m)
  }
  for (const d of drawn) {
    const onNote = ON_NOTE[d.cls]
    if (onNote) {
      const note = d.cls === 'artic' ? d.note : d.startid
      const symbol = d.cls === 'artic' ? ARTICS[d.artic ?? ''] : undefined
      take(
        d,
        marks.find(
          (m) =>
            !used.has(m) &&
            m.family === onNote &&
            m.note === note &&
            (!symbol || m.symbol === symbol),
        ),
      )
      continue
    }
    const part = ids.findIndex((p) => p.has(d.bar))
    if (part < 0) continue
    const measure = ids[part]!.get(d.bar)!
    const onStaff = (m: Mark) => d.staff === undefined || scoreStaff(score, m.part, m.staff) === d.staff
    if (d.cls === 'octave') {
      take(d, marks.find((m) => !used.has(m) && m.family === 'octave' && m.part === part && m.measure === measure && onStaff(m)))
      continue
    }
    const family = AT_BEAT[d.cls]
    if (!family) continue
    // a pedal's release is drawn in the measure its stop is in
    const release = d.cls === 'pedal' && d.dir === 'up'
    const near = (m: Mark) => {
      const at = release ? m.end : m
      return at ? Math.abs(beatOf(part, at.measure, at.tick) - (d.tstamp ?? 1)) : Infinity
    }
    const candidates = marks.filter(
      (m) =>
        m.family === family &&
        m.part === part &&
        onStaff(m) &&
        (release ? m.end?.measure === measure : !used.has(m) && m.measure === measure),
    )
    const best = candidates.reduce<Mark | undefined>((a, m) => (!a || near(m) < near(a) ? m : a), undefined)
    if (release) {
      if (best) out.set(d.id, best)
    } else take(d, best)
  }
  return out
}

/** The engraved ids of a mark. */
export const idsOf = (map: Map<string, Mark>, ref: MarkRef) =>
  [...map].flatMap(([id, m]) => (sameRef(m.ref, ref) ? [id] : []))

/** The marks drawn under an element (the pages), in document order. */
export function drawnMarks(root: Element): DrawnMark[] {
  const selector = SHEET_MARKS.map((c) => `g.${c}`).join(', ')
  return [...root.querySelectorAll(selector)].flatMap((g) => {
    const bar = g.closest('g.measure')?.id
    const cls = SHEET_MARKS.find((c) => g.classList.contains(c))
    if (!bar || !cls || !g.id) return []
    const data = (name: string) => g.getAttribute(`data-${name}`) ?? undefined
    const staff = data('staff')
    const tstamp = data('tstamp')
    const chord = g.closest('g.chord')
    return [
      {
        id: g.id,
        cls,
        bar,
        ...(staff && { staff: Number(staff) }),
        ...(tstamp && { tstamp: Number(tstamp) }),
        ...(data('startid') && { startid: data('startid')!.replace(/^#/, '') }),
        ...(data('dir') && { dir: data('dir') }),
        ...(cls === 'artic' && {
          artic: data('artic'),
          note: (chord?.querySelector('g.note') ?? g.closest('g.note'))?.id,
        }),
      },
    ]
  })
}
