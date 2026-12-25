// The keys a score is in, one for each key signature it goes through.
import { keyName } from './import-score'

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
// how often each step of the scale sounds in major and minor music
// (Krumhansl and Kessler, 1982)
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]

interface Section {
  /** its first measure, from 0 */
  from: number
  fifths: number
  mode?: string
  /** how long each of the twelve pitches sounds */
  weight: number[]
  /** the lowest pitch of its last measure with notes */
  low?: { bar: number; pitch: number }
}

/** Major or minor for a signature that doesn't say, whichever its notes fit
 * better; the bass a section ends on is most often its tonic. */
function modeOf({ fifths, weight, low }: Section): string | undefined {
  const total = weight.reduce((a, b) => a + b, 0)
  if (!total) return undefined
  const tonic = (((fifths * 7) % 12) + 12) % 12
  const fit = (root: number, profile: number[]) =>
    profile.reduce((sum, p, step) => sum + p * weight[(root + step) % 12]!, 0) / total +
    (low && low.pitch % 12 === root ? 0.6 : 0)
  return fit(tonic, MAJOR) >= fit((tonic + 9) % 12, MINOR) ? 'major' : 'minor'
}

/**
 * The keys of a MusicXML score, in the order they first come: "G minor",
 * then "E♭ major". Only signatures are read: a passage in another key
 * without one isn't found. Parts written for transposing instruments are
 * left out, as they are written in keys that don't sound.
 * shortcut: a signature changed inside a measure counts from its start.
 */
export function scoreKeys(xml: string): string[] {
  const parts = xml
    .split(/<part\s/)
    .slice(1)
    .filter((part) => !part.includes('<transpose'))
    .map((part) => part.split(/<measure\b/).slice(1))
  // the last part, the piano under a voice
  const sections: Section[] = []
  parts.at(-1)?.forEach((measure, from) => {
    const key = measure.match(/<key\b[^>]*>([\s\S]*?)<\/key>/)?.[1]
    const fifths = Number(key?.match(/<fifths>\s*(-?\d+)/)?.[1] ?? NaN)
    if (!key || Number.isNaN(fifths)) return
    const mode = key.match(/<mode>\s*(major|minor)/)?.[1]
    const last = sections.at(-1)
    if (last?.fifths === fifths && last.mode === mode) return
    sections.push({ from, fifths, mode, weight: Array.from({ length: 12 }, () => 0) })
  })
  if (!sections.length) return []
  for (const measures of parts) {
    let divisions = 1
    measures.forEach((measure, bar) => {
      divisions = Number(measure.match(/<divisions>\s*([\d.]+)/)?.[1]) || divisions
      const section = sections.filter((s) => s.from <= bar).at(-1)
      if (!section) return
      for (const [, note] of measure.matchAll(/<note\b[^>]*>([\s\S]*?)<\/note>/g)) {
        const step = note!.match(/<step>\s*([A-G])/)?.[1]
        const octave = Number(note!.match(/<octave>\s*(\d)/)?.[1])
        const length = Number(note!.match(/<duration>\s*([\d.]+)/)?.[1] ?? 0)
        if (!step || Number.isNaN(octave) || !length) continue
        const alter = Math.round(Number(note!.match(/<alter>\s*(-?[\d.]+)/)?.[1] ?? 0))
        const pitch = 12 * (octave + 1) + STEPS[step]! + alter
        section.weight[((pitch % 12) + 12) % 12]! += length / divisions
        if (!section.low || bar > section.low.bar || (bar === section.low.bar && pitch < section.low.pitch))
          section.low = { bar, pitch }
      }
    })
  }
  const names = sections
    // a signature with no notes under it is no key of the piece
    .filter((s) => sections.length === 1 || s.low)
    .map((s) => keyName(s.fifths, s.mode ?? modeOf(s)))
  return [...new Set(names.filter((n) => n !== undefined))]
}
