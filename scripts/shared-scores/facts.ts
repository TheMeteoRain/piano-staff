// What the Shared catalogue works out from a score's notes.
import type {
  Measure,
  PlaybackNote,
  PlaybackScore,
} from '../../packages/core/src/index'

const pitchClass = (key: string) => {
  const tonic = key.split(' ')[0]!
  const at = 'C D EF G A B'.indexOf(tonic[0]!)
  return (at + (tonic[1] === '♯' ? 1 : tonic[1] === '♭' ? 11 : 0)) % 12
}
// how often each step of the scale sounds in major and minor music
// (Krumhansl and Kessler, 1982)
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]

/** The key a score starts in, as one key: its signature stands for a major
 * and a minor key, and scores often leave the mode out or call everything
 * major, so the one the notes fit better is taken. */
export function minorOrMajor(key: string | undefined, notes: PlaybackNote[]): string | undefined {
  if (!key) return undefined
  let major: string
  let minor: string
  if (key.includes(' or ')) [major, minor] = key.split(' or ') as [string, string]
  else {
    const partner = MAJOR_OF[key] ?? MINOR_OF[key]
    if (!partner) return key
    ;[major, minor] = key.endsWith('minor') ? [partner, key] : [key, partner]
  }
  const weight = Array.from({ length: 12 }, () => 0)
  for (const n of notes) weight[n.pitch % 12]! += Math.min(n.keyMs, 2000)
  const fit = (tonic: number, profile: number[]) =>
    profile.reduce((sum, p, step) => sum + p * weight[(tonic + step) % 12]!, 0)
  // the last bass note is most often the tonic
  const end = Math.max(...notes.map((n) => n.timeMs))
  const bass = Math.min(...notes.filter((n) => n.timeMs > end - 50).map((n) => n.pitch)) % 12
  const total = weight.reduce((a, b) => a + b, 0)
  const score = (k: string, profile: number[]) =>
    fit(pitchClass(k), profile) / total + (bass === pitchClass(k) ? 0.6 : 0)
  return score(major, MAJOR) >= score(minor, MINOR) ? major : minor
}

const PAIRS = 'C♭/A♭ G♭/E♭ D♭/B♭ A♭/F E♭/C B♭/G F/D C/A G/E D/B A/F♯ E/C♯ B/G♯ F♯/D♯ C♯/A♯'
  .split(' ')
  .map((p) => p.split('/') as [string, string])
const MINOR_OF: Record<string, string> = Object.fromEntries(PAIRS.map(([a, b]) => [`${a} major`, `${b} minor`]))
const MAJOR_OF: Record<string, string> = Object.fromEntries(PAIRS.map(([a, b]) => [`${b} minor`, `${a} major`]))

/** The top line's first notes as steps from one to the next, the same in
 * every key: versions of one piece share most of them. */
export function tune(notes: PlaybackNote[]): number[] {
  const top = new Map<number, number>()
  for (const n of notes) {
    const t = Math.round(n.timeMs / 20)
    if (n.part !== 'lh') top.set(t, Math.max(top.get(t) ?? 0, n.pitch))
  }
  const line = [...top].sort(([a], [b]) => a - b).slice(0, 41).map(([, p]) => p)
  return line.slice(1).map((p, i) => p - line[i]!)
}

/** Whether a score plays as it is written: Verovio loses count of the time in
 * a few long ones, which then fall silent or jump from measure to measure. */
export function plays({
  notes,
  measures,
}: Pick<PlaybackScore, 'notes' | 'measures'>): boolean {
  const silent = notes.some(
    (n, i) => n.timeMs - (notes[i - 1]?.timeMs ?? 0) > 120_000,
  )
  const back = measures.filter(
    (m, i) => i > 0 && m.startMs < measures[i - 1]!.startMs - 1,
  )
  return !silent && back.length < measures.length / 10
}

/** The first measures as a MusicXML file of their own: at least four, and
 * enough for about ten seconds of music. */
export function opening(xml: string, measures: Measure[]): string {
  const at = measures.findIndex((m) => m.startMs >= 10_000)
  const keep = Math.min(12, Math.max(4, at < 0 ? measures.length : at))
  return xml
    .replace(/<!DOCTYPE[^>]*>/, '')
    .replace(/<(identification|defaults|work)>[\s\S]*?<\/\1>/g, '')
    .replace(/<movement-title>[\s\S]*?<\/movement-title>|<credit\b[\s\S]*?<\/credit>/g, '')
    .replace(/<lyric\b[\s\S]*?<\/lyric>|<print\b[^>]*?(?:\/>|>[\s\S]*?<\/print>)/g, '')
    .replace(/(<part\s[^>]*>)([\s\S]*?)(<\/part>)/g, (_, open: string, body: string, close: string) =>
      open + (body.match(/<measure\b[\s\S]*?<\/measure>/g) ?? []).slice(0, keep).join('') + close)
    .replace(/ (?:(?:default|relative)-[xy]|width)="[^"]*"/g, '')
    .replace(/>\s+</g, '><')
}
