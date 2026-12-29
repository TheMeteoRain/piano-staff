import {
  spell,
  type Beat,
  type Measure,
  type Onset,
  type Part,
  type PlaybackNote,
  type PlaybackScore,
} from '@piano-staff/core'
import type { MidiFile } from './midi'
import type { TimemapEntry } from './toolkit'

/** Converts MIDI ticks to milliseconds through the file's tempo changes. */
export function tickClock(midi: MidiFile): (tick: number) => number {
  const changes = midi.tracks
    .flatMap((t) => t.tempo)
    .sort((a, b) => a.tick - b.tick)
  // ms at the start of each tempo segment
  const segments: { tick: number; ms: number; msPerTick: number }[] = []
  let ms = 0
  let lastTick = 0
  let msPerTick = 500 / midi.ticksPerQuarter // MIDI default: 120 bpm
  for (const c of changes) {
    ms += (c.tick - lastTick) * msPerTick
    lastTick = c.tick
    msPerTick = c.usPerQuarter / 1000 / midi.ticksPerQuarter
    segments.push({ tick: c.tick, ms, msPerTick })
  }
  const first = { tick: 0, ms: 0, msPerTick: 500 / midi.ticksPerQuarter }
  return (tick) => {
    let s = first
    for (const seg of segments) {
      if (seg.tick > tick) break
      s = seg
    }
    return s.ms + (tick - s.tick) * s.msPerTick
  }
}

/**
 * Builds the playable notes of a score.
 *
 * `trackParts[i]` is the part of MIDI track i (Verovio writes one track per
 * staff after a tempo track). The sustain pedal of the piano tracks holds every
 * piano note until the pedal lifts, or until the same key is struck again.
 */
export function buildPlayback(
  midi: MidiFile,
  trackParts: Part[],
  measures: Measure[],
  beats: Beat[] = [],
): PlaybackScore {
  const ms = tickClock(midi)
  const isPiano = (part: Part) => part !== 'other'

  // the pedal acts on the whole instrument, so merge the piano tracks' pedal
  const pedalEvents = midi.tracks
    .flatMap((t, i) => (isPiano(trackParts[i] ?? 'other') ? t.pedal : []))
    .sort((a, b) => a.tick - b.tick)
  const pedalUps: number[] = []
  let down = false
  const downAt: number[] = []
  for (const e of pedalEvents) {
    if (e.down && !down) downAt.push(e.tick)
    if (!e.down && down) pedalUps.push(e.tick)
    down = e.down
  }
  // a pedal still down at the end lifts when the last written note ends
  if (down)
    pedalUps.push(
      Math.max(0, ...midi.tracks.flatMap((t) => t.notes.map((n) => n.endTick))),
    )
  // tick at which a key released at `tick` really stops sounding
  const pedalRelease = (tick: number) => {
    for (let i = 0; i < downAt.length; i++) {
      if (downAt[i]! <= tick && tick < pedalUps[i]!) return pedalUps[i]!
    }
    return tick
  }

  // each note with the tick at which it stops sounding
  const sounding: {
    note: PlaybackNote
    releaseTick: number
    keyUpTick: number
  }[] = []
  midi.tracks.forEach((track, i) => {
    const part = trackParts[i] ?? 'other'
    for (const n of track.notes) {
      sounding.push({
        note: {
          timeMs: ms(n.tick),
          durationMs: 0,
          keyMs: 0,
          pitch: n.pitch,
          velocity: n.velocity,
          part,
        },
        releaseTick: isPiano(part) ? pedalRelease(n.endTick) : n.endTick,
        keyUpTick: n.endTick,
      })
    }
  })
  sounding.sort(
    (a, b) => a.note.timeMs - b.note.timeMs || a.note.pitch - b.note.pitch,
  )

  // two voices striking the same piano key together are one key press
  const merged = sounding.filter((s, i) => {
    const prev = sounding[i - 1]
    if (!prev || !isPiano(s.note.part) || !isPiano(prev.note.part)) return true
    if (prev.note.timeMs !== s.note.timeMs || prev.note.pitch !== s.note.pitch)
      return true
    prev.releaseTick = Math.max(prev.releaseTick, s.releaseTick)
    prev.keyUpTick = Math.max(prev.keyUpTick, s.keyUpTick)
    prev.note.velocity = Math.max(prev.note.velocity, s.note.velocity)
    return false
  })

  // a held piano note stops when the same key is struck again
  const nextStrike = new Map<number, number>()
  for (let i = merged.length - 1; i >= 0; i--) {
    const { note, releaseTick, keyUpTick } = merged[i]!
    const restrike = isPiano(note.part) ? nextStrike.get(note.pitch) : undefined
    const end = Math.min(ms(releaseTick), restrike ?? Number.POSITIVE_INFINITY)
    note.durationMs = Math.max(1, end - note.timeMs)
    note.keyMs = Math.max(1, Math.min(ms(keyUpTick), end) - note.timeMs)
    if (isPiano(note.part)) nextStrike.set(note.pitch, note.timeMs)
  }
  const notes = merged.map((s) => s.note)

  const durationMs = notes.reduce(
    (m, n) => Math.max(m, n.timeMs + n.durationMs),
    0,
  )
  return { notes, measures, beats, durationMs }
}

/** A played bar's time signature: `count` notes of `unit` ("3/8"). */
export interface Meter {
  count: number
  unit: number
}

/** The beat of a time signature, in quarter notes: the note of its lower
 * number, or three of them in a compound metre (6/8, 9/8 and 12/8 count
 * dotted quarters). */
export function meterBeat(count: number, unit: number): number {
  return (4 / unit) * (isCompound(count) ? 3 : 1)
}
const isCompound = (count: number) => count > 3 && count % 3 === 0

const COMMON: Meter = { count: 4, unit: 4 }
// quarter notes: tuplets don't add up to the last digit
const SLACK = 0.01

/**
 * The beats of every played bar, counted from its start by its time
 * signature (`meterOf` its id), with their times interpolated between the
 * timemap's entries, which run in playing order. A pickup is the end of a
 * bar: its beats are counted back from the bar line, and none is accented. It
 * is a short first bar, or one that fills up the short bar before it (a
 * repeat inside a bar).
 */
export function scoreBeats(
  timemap: TimemapEntry[],
  meterOf: (measureId: string) => Meter | undefined,
): Beat[] {
  const starts = timemap.flatMap((e, i) => (e.measureOn ? [i] : []))
  const bars = starts.map((i) => timemap[i]!)
  const last = timemap.at(-1)
  if (!last) return []
  const beats: {
    q: number
    bar: number
    downbeat: boolean
    unit: number
    compound: boolean
  }[] = []
  // what the bar before lacks, unless it is a pickup itself
  let missing = Number.POSITIVE_INFINITY
  bars.forEach((bar, i) => {
    const { count, unit } = meterOf(bar.measureOn!) ?? COMMON
    const beat = meterBeat(count, unit)
    const end = bars[i + 1]?.qstamp ?? last.qstamp
    const length = end - bar.qstamp
    const lacks = (4 / unit) * count - length
    const pickup = lacks > SLACK && length <= missing + SLACK
    missing = lacks > SLACK && !pickup ? lacks : 0
    const first = pickup
      ? end - Math.floor((length + SLACK) / beat) * beat
      : bar.qstamp
    for (let k = 0; first + k * beat < end - SLACK; k++)
      beats.push({
        q: first + k * beat,
        bar: i,
        downbeat: !pickup && k === 0,
        unit: beat,
        compound: isCompound(count),
      })
  })

  // a time is looked up in its own bar, so that an entry out of order in a
  // long score can't move the beats after it
  const msAt = (q: number, bar: number) => {
    let a = bars[bar]!
    let b: TimemapEntry | undefined
    for (
      let j = starts[bar]!;
      j <= (starts[bar + 1] ?? timemap.length - 1);
      j++
    ) {
      const e = timemap[j]!
      if (e.qstamp <= q) {
        if (e.qstamp > a.qstamp) a = e
      } else if (!b || e.qstamp < b.qstamp) b = e
    }
    return b
      ? a.tstamp +
          ((q - a.qstamp) / (b.qstamp - a.qstamp)) * (b.tstamp - a.tstamp)
      : a.tstamp
  }
  return beats.map(({ q, bar, downbeat, unit, compound }, i) => {
    const quarters = (beats[i + 1]?.q ?? q + unit) - q
    // the smallest clicks that fit before the next beat
    const parts = (quarters / unit) * (compound ? 3 : 2)
    return {
      timeMs: msAt(q, bar),
      downbeat,
      quarters,
      parts:
        Math.abs(parts - Math.round(parts)) < SLACK * 3
          ? Math.max(1, Math.round(parts))
          : 1,
    }
  })
}

const attribute = (tag: string, name: string) =>
  tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1]

const STEPS: Record<string, number> = {
  c: 0,
  d: 2,
  e: 4,
  f: 5,
  g: 7,
  a: 9,
  b: 11,
}
const ALTERS: Record<string, [string, number]> = {
  s: ['#', 1],
  f: ['b', -1],
  n: ['', 0],
}

/** Each note's key and name as the score writes it ("A♭4"), by element id:
 * from its written accidental, or the one the key signature or an earlier
 * accidental in the bar gives it (`accid.ges`). Under an octave line (8va)
 * the octave is the one that sounds, as that names the key to press.
 * shortcut: double sharps and flats get no name (the MIDI spelling stands
 * in); spell them when a piece needs them. */
function writtenNotes(
  mei: string,
): Map<string, { pitch: number; name: string }> {
  const notes = new Map<string, { pitch: number; name: string }>()
  for (const [element, tag] of mei.matchAll(
    /(<note\b[^>]*?)(?:\/>|>[\s\S]*?<\/note>)/g,
  )) {
    const id = attribute(tag!, 'xml:id')
    const step = attribute(tag!, 'pname')
    const oct = attribute(tag!, 'oct')
    const sounding = attribute(tag!, 'oct.ges') ?? oct
    const accid =
      attribute(element, 'accid') ?? attribute(element, 'accid.ges') ?? 'n'
    const alter = ALTERS[accid]
    if (!id || !step || !oct || !alter || STEPS[step] === undefined) continue
    notes.set(id, {
      pitch: (Number(sounding) + 1) * 12 + STEPS[step] + alter[1],
      name: spell(`${step.toUpperCase()}${alter[0]}${sounding}`),
    })
  }
  return notes
}

/** Gives each played note its written name (from the score's MEI): the
 * note of the same key in the onset nearest its time. */
export function namePlayback(
  playback: PlaybackScore,
  onsets: Onset[],
  mei: string,
): PlaybackScore {
  const written = writtenNotes(mei)
  let i = 0
  for (const note of playback.notes) {
    while (
      i + 1 < onsets.length &&
      Math.abs(onsets[i + 1]!.timeMs - note.timeMs) <=
        Math.abs(onsets[i]!.timeMs - note.timeMs)
    )
      i++
    const id = onsets[i]?.notes.find(
      (n) => written.get(n)?.pitch === note.pitch,
    )
    if (!id) continue
    note.name = written.get(id)!.name
    const chordMs = onsets[i]!.rolled?.[id]
    if (chordMs !== undefined) note.chordMs = chordMs
  }
  return playback
}

/** The onsets with the start of each rolled chord (from the score's MEI) on
 * its notes, which play one after another. */
export function withRolledChords(onsets: Onset[], mei: string): Onset[] {
  const chords = new Map<string, string[]>()
  for (const [, tag, inside] of mei.matchAll(
    /(<chord\b[^>]*[^/]>)([\s\S]*?)<\/chord>/g,
  ))
    chords.set(
      attribute(tag!, 'xml:id') ?? '',
      [...inside!.matchAll(/<note\b[^>]*>/g)].map(
        ([note]) => attribute(note, 'xml:id') ?? '',
      ),
    )
  const rolls = new Map<string, { startMs: number; played: Set<string> }>()
  for (const [tag] of mei.matchAll(/<arpeg\b[^>]*>/g)) {
    const roll = { startMs: 0, played: new Set<string>() }
    for (const ref of attribute(tag, 'plist')?.split(/\s+/) ?? []) {
      const id = ref.slice(1)
      for (const note of chords.get(id) ?? [id]) rolls.set(note, roll)
    }
  }
  if (!rolls.size) return onsets
  return onsets.map((onset) => {
    const rolled: Record<string, number> = {}
    for (const id of onset.notes) {
      const roll = rolls.get(id)
      if (!roll) continue
      // a note that comes again begins the chord again (a repeat)
      if (roll.played.has(id)) roll.played.clear()
      if (!roll.played.size) roll.startMs = onset.timeMs
      roll.played.add(id)
      rolled[id] = roll.startMs
    }
    return Object.keys(rolled).length ? { ...onset, rolled } : onset
  })
}
