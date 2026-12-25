// Turns what read.ts found into Shared's pieces: cleans titles, gives each
// score a level, and puts the scores of one piece together.
import { createHash } from 'node:crypto'
import { fold } from '../../packages/core/src/browse'

/** A score as read.ts and its collection describe it. */
export interface Entry {
  id: string
  title: string
  /** what tells it apart from others of the same title */
  subtitle: string
  composer: string
  style: string
  /** other names it is known by */
  also: string[]
  key?: string
  time?: string
  bars: number
  level: number
  /** how well known it is in its collection; only the order matters */
  known: number
  tune: number[]
  from: string
}

/** A score's level, 0 to 4, from its demands (facts.ts). The weights are a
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

const SMALL = /^(a|an|and|at|by|de|der|des|di|du|et|for|from|in|la|le|of|on|or|the|to|und|von|with)$/i

/** A title as a printed list would have it: spaced catalogue numbers, no
 * leftovers of the file it came from, not all in capitals or small letters. */
export function cleanTitle(title: string): string {
  let t = title
    .replace(/\.(mxl|mscz|musicxml|xml|mid)\b/gi, '')
    .replace(/_/g, ' ')
    .replace(/ \(ballet\)/g, '')
    .replace(/\((op\.? \d+)\)/i, '$1')
    .replace(/\((?:easy|beginner|piano|piano solo|edit|solo)[^)]*\)/gi, '')
    .replace(/\b(Op|No|Anh|BWV|KV?|D|Hob|HWV|RV|WoO|S|P|B|TWV|Nr|H)\.\s*(?=\d)/g, (_, c: string) =>
      /^(BWV|HWV|RV|WoO|TWV|KV?)$/.test(c) ? `${c} ` : `${c}. `)
    .replace(/\bop\.? ?(?=\d)/gi, 'Op. ')
    .replace(/\bNo (?=\d)/g, 'No. ')
    .replace(/\bin ([A-G])[- ](sharp|flat)\b/gi, (_, n: string, s: string) => `in ${n.toUpperCase()}${s.toLowerCase() === 'flat' ? '♭' : '♯'}`)
    .replace(/\bbwv\b/gi, 'BWV')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–—,.:]+|[\s\-–—,:]+$/g, '')
  const letters = t.replace(/[^\p{L}]/gu, '')
  if (letters.length > 3 && (letters === letters.toUpperCase() || letters === letters.toLowerCase()))
    t = t
      .split(' ')
      .map((w, i) =>
        /\d/.test(w) || /^(BWV|KV?|[IVX]+|WoO|HWV|RV)$/.test(w) ? w
        : i && SMALL.test(w) ? w.toLowerCase()
        : w.toLowerCase().replace(/\p{L}/u, (c) => c.toUpperCase()))
      .join(' ')
  return t.replace(/^\p{L}/u, (c) => c.toUpperCase())
}

/** "Waltzes Op.64 — Op 64 No 1" is one of a set: "Waltzes, Op. 64 No. 1". */
export function setTitle(title: string): string {
  const [head, tail] = title.split(' — ').map(cleanTitle) as [string, string?]
  if (!tail) return head
  const work = /,? ?\b(?:Op|S|D|K|BWV|WoO|Anh)\.? \d+\S*(?: No\. \d+)?/
  const at = tail.match(/\b(?:Op\. \d+ No\. \d+|Op\. \d+|No\. \d+|BWV \d+|K \d+)/)?.[0]
  if (!at) return `${head}: ${tail}`
  const own = head.match(work)?.[0].replace(/^,? /, '')
  return own && at.startsWith('No.')
    ? `${head.replace(work, '').trim()}, ${own.replace(/ No\. \d+$/, '')} ${at}`
    : `${head.replace(work, '').trim()}, ${at}`
}

/** How much of two tunes is the same, 0 to 1, wherever in them it is: the
 * share of the shorter one's runs of four steps the other has. */
export function alike(a: number[], b: number[]): number {
  const runs = (t: number[]) =>
    new Set(t.slice(3).map((_, i) => t.slice(i, i + 4).join(' ')).filter((r) => r !== '0 0 0 0'))
  const [x, y] = [runs(a), runs(b)]
  const least = Math.min(x.size, y.size)
  if (least < 5) return 0
  return [...x].filter((r) => y.has(r)).length / least
}

const catalogue = (title: string) =>
  title.match(/\b(?:Op\. \d+ No\. \d+|BWV (?:Anh\. ?)?\d+|K\.? ?\d+|WoO \d+|D\. \d+)/)?.[0].replace(/\W/g, '')

/** The scores of each piece together, the best-known score first, and the
 * pieces by how well known they are. Scores are of one piece when the
 * composer is the same and so is the tune: titles alone also match the
 * movements of a work and the pieces of a set. */
export function group(entries: Entry[]): Entry[][] {
  const groups: Entry[][] = []
  const byComposer = new Map<string, Entry[][]>()
  for (const entry of [...entries].sort((a, b) => b.known - a.known)) {
    const own = byComposer.get(entry.composer) ?? []
    byComposer.set(entry.composer, own)
    const number = catalogue(entry.title)
    const same = own.find((g) => {
      const like = Math.max(...g.slice(0, 4).map((e) => alike(e.tune, entry.tune)))
      const named =
        fold(g[0]!.title) === fold(entry.title) ||
        (!!number && number === catalogue(g[0]!.title))
      return like >= (named ? 0.2 : 0.5)
    })
    if (same) same.push(entry)
    else {
      const made = [entry]
      own.push(made)
      groups.push(made)
    }
  }
  const total = (g: Entry[]) => g.reduce((sum, e) => sum + e.known, 0)
  return groups.sort((a, b) => total(b) - total(a))
}

/** The start of a file's SHA-256. The app compares a score's with the file a
 * learner added (updateOf in packages/core/src/shared.ts). */
export const fingerprint = (bytes: Uint8Array): string =>
  createHash('sha256').update(bytes).digest('hex').slice(0, 10)

/** A packed score in catalogue.json, as far as its date needs it: its id
 * first, its fingerprint and date last (build.ts). */
type Dated = [id: string, ...unknown[], hash: string, updated: number]

/** When a score's file last changed, in seconds since 1970 (UTC): what the
 * catalogue made before says while the fingerprint is the same, else `now`. */
export function dates(before: { pieces: unknown[][] } | undefined, now: number) {
  const known = new Map(
    before?.pieces.flatMap((p) => p[6] as Dated[]).map((score) => [score[0], score.slice(-2)]),
  )
  return (id: string, hash: string): number => {
    const [was, updated] = known.get(id) ?? []
    return was === hash ? (updated as number) : now
  }
}

/** What sets a score apart from others of its piece: its subtitle, unless
 * that repeats the title or the composer or was garbled in the file. */
export function versionName({ subtitle, composer }: Pick<Entry, 'subtitle' | 'composer'>, title: string): string {
  const plain = (text: string) => fold(text).replace(/[^a-z0-9]/g, '')
  const own = plain(subtitle)
  const last = plain(composer.split(' ').at(-1)!)
  const garbled = /[ÐÑÂÃ\ufffd]/.test(subtitle)
  if (!own || garbled || plain(title).includes(own) || (own.endsWith(last) && own.length < last.length + 5)) return ''
  return subtitle.length > 60 ? `${subtitle.slice(0, 58).replace(/\s+\S*$/, '')}…` : subtitle
}
