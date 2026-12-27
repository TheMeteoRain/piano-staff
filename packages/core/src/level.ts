// How hard a score is to play, estimated from its notes: the same for the
// scores in Shared and the learner's own.
import type { Part } from './score'

interface Sounding {
  timeMs: number
  part: Part
  /** MIDI number */
  pitch: number
}

const share = (values: number[], at: number) =>
  values.length ? [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) * at)]! : 0

/** What makes a score hard to play, for estimating its level (level): how
 * fast notes come, how many sound at once in a hand, how far a hand stretches
 * and jumps, how many black keys it plays, its length and its hands. */
export function demands(all: Sounding[], bars: number): number[] {
  const piano = all.filter((n) => n.part !== 'other')
  const notes = piano.length ? piano : all
  const hands = (['rh', 'lh', 'other'] as const)
    .map((part) => {
      const onsets = new Map<number, number[]>()
      for (const n of notes) {
        if (n.part !== part) continue
        const at = Math.round(n.timeMs / 15)
        const chord = onsets.get(at)
        if (chord) chord.push(n.pitch)
        else onsets.set(at, [n.pitch])
      }
      return [...onsets].sort(([a], [b]) => a - b)
    })
    .filter((h) => h.length > 0)
  // attacks a second in each two-second window, the busiest quarter of them
  const windows = new Map<number, number>()
  for (const hand of hands)
    for (const [t] of hand) {
      const w = Math.floor((t * 15) / 2000)
      windows.set(w, (windows.get(w) ?? 0) + 0.5)
    }
  const speed = share([...windows.values()], 0.8)
  const chords = hands.flatMap((h) => h.map(([, p]) => p.length))
  const chord = chords.reduce((a, b) => a + b, 0) / chords.length
  const span = share(hands.flatMap((h) => h.map(([, p]) => Math.max(...p) - Math.min(...p))), 0.93)
  const jumps = hands.flatMap((h) => h.slice(1).map(([, p], i) => Math.abs(p[0]! - h[i]![1][0]!)))
  const jump = jumps.filter((j) => j > 9).length / Math.max(1, jumps.length)
  const black = notes.filter((n) => [1, 3, 6, 8, 10].includes(n.pitch % 12)).length / notes.length
  return [
    Math.log2(Math.max(1, speed)),
    chord - 1,
    Math.max(0, span - 4) / 10,
    jump,
    black,
    Math.log2(Math.max(8, bars) / 8),
    hands.length > 1 ? 1 : 0,
  ].map((v) => Math.round(v * 1000) / 1000)
}

/** A score's level, 0 to 4 (LEVELS), from its demands. The weights are a
 * least-squares fit to 73 well-known pieces whose difficulty is agreed on;
 * for those the level is right or one off for 70. */
export function level(demands: number[]): number {
  const [speed, chord, span, jump, black, length, hands] = demands as [number, number, number, number, number, number, number]
  // with both hands on one staff the reaches of a hand can't be told
  const reach = hands
    ? 0.5 * Math.min(chord, 1) + 1.14 * Math.min(span, 1.2) + 0.73 * Math.min(jump, 0.5)
    : chord < 0.05 ? -0.5 : 0.6
  const raw =
    0.6 * speed + reach + 0.54 * black + 0.2 * length + 0.43 * Math.max(0, speed - 3) - 0.81
  // a fit pulls to the middle; this spreads it out again
  return Math.max(0, Math.min(4, Math.round(2 + (raw - 2) * 1.25)))
}

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const UNITS: Record<string, number> = { '16th': 0.25, eighth: 0.5, quarter: 1, half: 2, whole: 4 }
const number = (xml: string, tag: string) =>
  Number(xml.match(new RegExp(`<${tag}>\\s*(-?[\\d.]+)`))?.[1] ?? NaN)

/** A piano written as two parts: joined by a brace, or the score's only two,
 * with a keyboard's sound each and treble over bass (the engine's staffParts).
 * The place of the first among the parts, or -1. */
function handsInParts(xml: string): number {
  const open = new Map<string, { brace: boolean; from: number }>()
  let parts = 0
  const list = xml.match(/<part-list\b[\s\S]*?<\/part-list>/)?.[0] ?? ''
  for (const [tag] of list.matchAll(/<score-part\b|<part-group\b(?:[^>]*\/>|[\s\S]*?<\/part-group>)/g)) {
    if (tag.startsWith('<score-part')) {
      parts++
      continue
    }
    const id = tag.match(/^[^>]*\bnumber="([^"]*)"/)?.[1] ?? '1'
    if (/^[^>]*\btype="start"/.test(tag)) open.set(id, { brace: tag.includes('>brace<'), from: parts })
    else {
      const group = open.get(id)
      if (group?.brace && parts - group.from === 2) return group.from
      open.delete(id)
    }
  }
  const sounds = [...list.matchAll(/<midi-program>\s*(\d+)/g)].map((m) => Number(m[1]))
  const clefs = xml.split(/<part\s/).slice(1).map((part) => part.match(/<sign>\s*(\w+)/)?.[1])
  const keyboards = sounds.length === 2 && sounds.every((n) => n >= 1 && n <= 8)
  return parts === 2 && keyboards && clefs.join('') === 'GF' ? 0 : -1
}

/** The notes of a MusicXML score as they are struck, each measure once. The
 * piano is the first part on two staves, or two parts joined by a brace;
 * without one, all is `other`. */
function struck(xml: string): { notes: Sounding[]; bars: number } {
  const parts = xml
    .split(/<part\s/)
    .slice(1)
    .map((part) => part.split(/<measure\b/).slice(1))
  const piano = parts.findIndex((p) => p[0] && number(p[0], 'staves') === 2)
  const pair = piano < 0 ? handsInParts(xml) : -1
  const hand = (p: number, note: string): Part => {
    if (pair >= 0) return p === pair ? 'rh' : p === pair + 1 ? 'lh' : 'other'
    return p !== piano ? 'other' : number(note, 'staff') === 2 ? 'lh' : 'rh'
  }
  const found: { bar: number; at: number; part: Part; pitch: number }[] = []
  const tempos: { bar: number; at: number; bpm: number }[] = []
  // in quarters
  const lengths: number[] = []
  parts.forEach((measures, p) => {
    let divisions = 1
    measures.forEach((measure, bar) => {
      let at = 0
      let struckAt = 0
      let end = 0
      for (const [all, tag, body = ''] of measure.matchAll(
        /<(note|backup|forward|attributes|metronome|sound)\b(?:[^>]*\/>|[^>]*>([\s\S]*?)<\/\1>)/g,
      )) {
        if (tag === 'attributes') divisions = number(body, 'divisions') || divisions
        else if (tag === 'sound' || tag === 'metronome') {
          const unit = UNITS[body.match(/<beat-unit>\s*([^<\s]+)/)?.[1] ?? 'quarter'] ?? 1
          const bpm =
            tag === 'sound'
              ? Number(all.match(/^<sound\b[^>]*\btempo="([\d.]+)"/)?.[1])
              : number(body, 'per-minute') * unit * (body.includes('<beat-unit-dot') ? 1.5 : 1)
          if (bpm > 0) tempos.push({ bar, at, bpm })
        } else {
          const length = (number(body, 'duration') || 0) / divisions
          if (tag === 'backup') at -= length
          else if (tag === 'forward') at += length
          else if (length) {
            // a chord's notes are struck with its first; grace notes have no length
            if (!body.includes('<chord')) {
              struckAt = at
              at += length
            }
            const step = STEPS[body.match(/<step>\s*([A-G])/)?.[1] ?? '']
            if (step !== undefined && !/<tie\b[^>]*type="stop"/.test(body))
              found.push({
                bar,
                at: struckAt,
                part: hand(p, body),
                pitch: 12 * (number(body, 'octave') + 1) + step + Math.round(number(body, 'alter') || 0),
              })
          }
        }
        end = Math.max(end, at)
      }
      lengths[bar] = Math.max(lengths[bar] ?? 0, end)
    })
  })
  const starts = lengths.map(((sum) => (l: number) => (sum += l) - l)(0))
  const place = (e: { bar: number; at: number }) => starts[e.bar]! + e.at
  // MusicXML without a tempo plays at 120
  const steps = [{ from: 0, ms: 0, quarter: 500 }]
  for (const t of tempos.sort((a, b) => place(a) - place(b))) {
    const last = steps.at(-1)!
    const from = place(t)
    steps.push({ from, ms: last.ms + (from - last.from) * last.quarter, quarter: 60_000 / t.bpm })
  }
  let on = 0
  const notes = found.sort((a, b) => place(a) - place(b)).map((n) => {
    const q = place(n)
    while (steps[on + 1] && steps[on + 1]!.from <= q) on++
    const step = steps[on]!
    return { timeMs: step.ms + (q - step.from) * step.quarter, part: n.part, pitch: n.pitch }
  })
  return { notes, bars: lengths.length }
}

/** The level of a MusicXML score, 0 to 4; undefined for one too short to
 * tell (under four measures or twelve notes). */
export function scoreLevel(xml: string): number | undefined {
  const { notes, bars } = struck(xml)
  return bars < 4 || notes.length < 12 ? undefined : level(demands(notes, bars))
}
