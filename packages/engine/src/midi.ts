/** The parts of a Standard MIDI File the engine needs. */
export interface MidiFile {
  ticksPerQuarter: number
  tracks: MidiTrack[]
}

export interface MidiTrack {
  notes: { tick: number; endTick: number; pitch: number; velocity: number }[]
  /** sustain pedal (CC64): down from `tick` until the next event with down=false */
  pedal: { tick: number; down: boolean }[]
  /** tempo changes, in microseconds per quarter note */
  tempo: { tick: number; usPerQuarter: number }[]
}

export function readMidi(bytes: Uint8Array): MidiFile {
  let p = 0
  const u32 = () =>
    ((bytes[p++]! << 24) |
      (bytes[p++]! << 16) |
      (bytes[p++]! << 8) |
      bytes[p++]!) >>>
    0
  const u16 = () => (bytes[p++]! << 8) | bytes[p++]!
  const tag = () =>
    String.fromCharCode(bytes[p++]!, bytes[p++]!, bytes[p++]!, bytes[p++]!)
  const vlq = () => {
    let v = 0
    let b: number
    do {
      b = bytes[p++]!
      v = (v << 7) | (b & 0x7f)
    } while (b & 0x80)
    return v
  }

  if (tag() !== 'MThd') throw new Error('Not a MIDI file')
  const headerEnd = u32() + p
  u16() // format
  const trackCount = u16()
  const division = u16()
  if (division & 0x8000) throw new Error('SMPTE time division is not supported')
  p = headerEnd

  const tracks: MidiTrack[] = []
  for (let t = 0; t < trackCount; t++) {
    if (tag() !== 'MTrk') throw new Error('Malformed MIDI track')
    const end = u32() + p
    const track: MidiTrack = { notes: [], pedal: [], tempo: [] }
    // note-ons waiting for their note-off, per channel and pitch
    const open = new Map<number, { tick: number; velocity: number }[]>()
    let tick = 0
    let status = 0
    while (p < end) {
      tick += vlq()
      if (bytes[p]! & 0x80) status = bytes[p++]!
      if (status === 0xff) {
        const type = bytes[p++]!
        const len = vlq()
        if (type === 0x51 && len === 3) {
          track.tempo.push({
            tick,
            usPerQuarter:
              (bytes[p]! << 16) | (bytes[p + 1]! << 8) | bytes[p + 2]!,
          })
        }
        p += len
        continue
      }
      if (status === 0xf0 || status === 0xf7) {
        p += vlq()
        continue
      }
      const kind = status & 0xf0
      const channel = status & 0x0f
      const a = bytes[p++]!
      const b = kind === 0xc0 || kind === 0xd0 ? 0 : bytes[p++]!
      const key = channel * 128 + a
      if (kind === 0x90 && b > 0) {
        const list = open.get(key) ?? []
        list.push({ tick, velocity: b })
        open.set(key, list)
      } else if (kind === 0x80 || (kind === 0x90 && b === 0)) {
        const on = open.get(key)?.shift()
        if (on)
          track.notes.push({
            tick: on.tick,
            endTick: tick,
            pitch: a,
            velocity: on.velocity,
          })
      } else if (kind === 0xb0 && a === 64) {
        track.pedal.push({ tick, down: b >= 64 })
      }
    }
    p = end
    track.notes.sort((x, y) => x.tick - y.tick || x.pitch - y.pitch)
    tracks.push(track)
  }
  return { ticksPerQuarter: division, tracks }
}
