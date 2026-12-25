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

/**
 * A beat on every quarter note, interpolated between timemap entries (which
 * run in playing order); a beat that starts a bar is a downbeat.
 * shortcut: compound meters (6/8) also click quarters; click the dotted
 * quarter from the meter when the metronome needs it.
 */
export function quarterBeats(timemap: TimemapEntry[]): Beat[] {
  if (timemap.length === 0) return []
  const bars = new Set(timemap.filter((e) => e.measureOn).map((e) => e.qstamp))
  const beats: Beat[] = []
  let j = 0
  for (
    let q = Math.ceil(timemap[0]!.qstamp);
    q <= timemap.at(-1)!.qstamp;
    q++
  ) {
    while (j < timemap.length - 2 && timemap[j + 1]!.qstamp <= q) j++
    const a = timemap[j]!
    const b = timemap[j + 1] ?? a
    const span = b.qstamp - a.qstamp
    const timeMs = span
      ? a.tstamp + ((q - a.qstamp) / span) * (b.tstamp - a.tstamp)
      : a.tstamp
    beats.push({ timeMs, downbeat: bars.has(q) })
  }
  return beats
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
 * accidental in the bar gives it (`accid.ges`).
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
      name: spell(`${step.toUpperCase()}${alter[0]}${oct}`),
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
    if (id) note.name = written.get(id)!.name
  }
  return playback
}
