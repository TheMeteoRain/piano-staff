// Searching and narrowing down a long list of pieces: the learner's Library
// and the scores in Shared (shared.ts) use the same words, filters and
// counts.

/** The levels of a score, easiest first; a score's level is its index. */
export const LEVELS = ['Beginner', 'Easy', 'Medium', 'Hard', 'Expert'] as const

/** One way a piece can be played: its level and its measures, each when
 * known. */
export interface Version {
  level?: number
  bars?: number
}

/** Who can see a piece in the Library: everyone, as it was taken from Shared
 * (Public), or only the learner, whose own it is (Private). */
export type Visibility = 'Public' | 'Private'

/** What the search and the filters look at. A piece of the learner's has
 * one version; one in Shared has every score of it. */
export interface Findable {
  title: string
  composer: string
  keys?: string[]
  style?: string
  /** a piece in the Library: its tags */
  visibility?: Visibility[]
  versions: Version[]
  /** more to find it by: the names of its collections, its nicknames */
  also?: string[]
}

export type Facet = 'level' | 'style' | 'composer' | 'key' | 'length' | 'visibility'
/** The chosen values of each filter, of which a piece has to fit one; the
 * filters left out are Any. */
export type Facets = Partial<Record<Facet, string[]>>

export const FACETS: { value: Facet; label: string }[] = [
  { value: 'visibility', label: 'Visibility' },
  { value: 'level', label: 'Level' },
  { value: 'style', label: 'Style' },
  { value: 'composer', label: 'Composer' },
  { value: 'key', label: 'Key' },
  { value: 'length', label: 'Length' },
]

const LENGTHS = [
  { value: 'short', label: 'Up to 24 measures', from: 0, to: 24 },
  { value: 'mid', label: '25 to 64 measures', from: 25, to: 64 },
  { value: 'long', label: '65 or more', from: 65, to: Infinity },
]
const lengthOf = (bars: number) => LENGTHS.find((l) => bars <= l.to)!.value

/** What a filter's value is called: its level or length, or itself. */
export const facetLabel = (facet: Facet, value: string): string =>
  facet === 'level'
    ? (LEVELS[Number(value)] ?? value)
    : facet === 'length'
      ? (LENGTHS.find((l) => l.value === value)?.label ?? value)
      : value

// ---- words ---------------------------------------------------------------

/** Lower case, without accents, a flat or sharp sign spelled out; one
 * character in gives the same place out except for the signs. */
export const fold = (text: string) =>
  text
    .replace(/♭/g, ' flat')
    .replace(/♯/g, ' sharp')
    .normalize('NFD')
    // combining marks; no Unicode property escapes, which the phone runtime lacks
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/** The words of a search. A key ("a minor", "d flat", "c# minor") is one
 * phrase, half typed too; the rest are separate words. */
export function searchWords(search: string): string[] {
  let rest = fold(search)
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(^| )([a-g])#/, '$1$2 sharp')
    .replace(/(^| )([a-g])b(?= m|$)/, '$1$2 flat')
  let key: string | undefined
  rest = rest.replace(
    /(^| )([a-g](?: (?:flat|sharp))?(?: (?:ma?j?o?r?|mi?n?o?r?))?)(?= |$)/,
    (all, space: string, found: string) => {
      if (found.length < 2) return all
      key = found
      return space
    },
  )
  return [key, ...rest.split(' ')].filter((w) => !!w) as string[]
}

/** Where `word` starts a word of an already folded text, or -1. */
function wordAt(folded: string, word: string, from = 0): number {
  for (let at = folded.indexOf(word, from); at >= 0; at = folded.indexOf(word, at + 1))
    if (at === 0 || !/[a-z0-9]/.test(folded[at - 1]!)) return at
  return -1
}

const holdsWords = (folded: string, words: string[]) =>
  words.every((w) => wordAt(folded, w) >= 0)

/** A text cut where the search matches it, for marking the matches. */
export function marked(
  text: string,
  words: string[],
): { text: string; hit: boolean }[] {
  const chars = [...text]
  // one folded character for each of the text's, so places agree
  const folded = chars.map((c) => fold(c).trim()[0] ?? ' ').join('')
  const hit = chars.map(() => false)
  for (const word of words)
    for (let at = wordAt(folded, word); at >= 0; at = wordAt(folded, word, at + 1))
      hit.fill(true, at, at + word.length)
  const parts: { text: string; hit: boolean }[] = []
  chars.forEach((c, i) => {
    const last = parts.at(-1)
    if (last && last.hit === hit[i]) last.text += c
    else parts.push({ text: c, hit: hit[i]! })
  })
  return parts
}

/** Why a piece matches a search when its title and composer don't say so:
 * one of its keys, or what else it is found by (a collection's name). */
export function matchReason(piece: Findable, words: string[]): string | undefined {
  const seen = fold(`${piece.title} ${piece.composer}`)
  const left = words.filter((w) => wordAt(seen, w) < 0)
  if (!left.length) return undefined
  return [...(piece.keys ?? []), piece.style, ...(piece.also ?? [])].find(
    (text) => text && left.some((w) => wordAt(fold(text), w) >= 0),
  )
}

// the folded text of each piece, made once: a search over the whole of
// Shared runs on every key press
const texts = new WeakMap<Findable, string>()
function textOf(piece: Findable) {
  let text = texts.get(piece)
  if (text === undefined) {
    text = fold(
      [piece.title, piece.composer, ...(piece.keys ?? []), piece.style, ...(piece.also ?? [])]
        .filter(Boolean)
        .join(' · '),
    )
    texts.set(piece, text)
  }
  return text
}

// ---- filters -------------------------------------------------------------

/** Nothing is chosen, or one of the piece's values is. */
const fits = (chosen: string[] | undefined, values: (string | undefined)[] = []) =>
  !chosen || values.some((v) => v !== undefined && chosen.includes(v))

/** The versions of a piece that fit the Level and Length filters. */
export const fitting = <V extends Version>(versions: V[], facets: Facets): V[] =>
  versions.filter(
    (v) =>
      fits(facets.level, v.level === undefined ? [] : [String(v.level)]) &&
      fits(facets.length, v.bars === undefined ? [] : [lengthOf(v.bars)]),
  )

const inFacets = (piece: Findable, facets: Facets) =>
  fits(facets.style, [piece.style]) &&
  fits(facets.composer, [piece.composer]) &&
  fits(facets.visibility, piece.visibility) &&
  fits(facets.key, piece.keys) &&
  (!(facets.level || facets.length) || fitting(piece.versions, facets).length > 0)

/** The pieces that hold every word of the search and fit every filter (one
 * of their versions fits both Level and Length), in the order given. */
export function find<P extends Findable>(
  pieces: P[],
  search: string,
  facets: Facets = {},
): P[] {
  const words = searchWords(search)
  return pieces.filter((p) => inFacets(p, facets) && holdsWords(textOf(p), words))
}

export interface FacetChoice {
  value: string
  label: string
  /** how many pieces it alone would leave, the other filters kept */
  count: number
}

/** The last word of a composer's name, which lists sort by. */
export const surname = (composer: string) =>
  composer.trim().split(/\s+/).pop() ?? ''

const byText = (a: string, b: string) =>
  a.localeCompare(b, 'en', { sensitivity: 'base', numeric: true })

/** A filter's choices with how many pieces each would leave: only those
 * that leave some, and the chosen ones. Levels and lengths in their order,
 * composers by surname, the rest by name. */
export function facetChoices(
  pieces: Findable[],
  search: string,
  facets: Facets,
  facet: Facet,
): FacetChoice[] {
  const counts = new Map<string, number>()
  const others = { ...facets, [facet]: undefined }
  for (const piece of find(pieces, search, others)) {
    const values =
      facet === 'level' || facet === 'length'
        ? new Set(
            fitting(piece.versions, others).flatMap((v) =>
              facet === 'level'
                ? v.level === undefined ? [] : [String(v.level)]
                : v.bars === undefined ? [] : [lengthOf(v.bars)],
            ),
          )
        : facet === 'key'
          ? (piece.keys ?? [])
          : facet === 'visibility'
            ? (piece.visibility ?? [])
            : [piece[facet]]
    for (const value of values)
      if (value) counts.set(value, (counts.get(value) ?? 0) + 1)
  }
  for (const chosen of facets[facet] ?? []) if (!counts.has(chosen)) counts.set(chosen, 0)
  const order = LENGTHS.map((l) => l.value)
  return [...counts]
    .map(([value, count]) => ({ value, count, label: facetLabel(facet, value) }))
    .sort((a, b) =>
      facet === 'level'
        ? Number(a.value) - Number(b.value)
        : facet === 'length'
          ? order.indexOf(a.value) - order.indexOf(b.value)
          : facet === 'composer'
            ? byText(surname(a.value), surname(b.value)) || byText(a.value, b.value)
            : byText(a.value, b.value),
    )
}

/** The levels a piece comes in: "Easy", "Easy to hard". */
export function levelRange(versions: Version[]): string {
  const levels = versions.flatMap((v) => (v.level === undefined ? [] : [v.level]))
  if (!levels.length) return ''
  const low = LEVELS[Math.min(...levels)]!
  const high = LEVELS[Math.max(...levels)]!
  return low === high ? low : `${low} to ${high.toLowerCase()}`
}

/** The letter a piece files under when a list is sorted by title or by
 * composer, for jumping to it: "A" to "Z", or "#". */
export function fileLetter(piece: Findable, by: 'title' | 'composer'): string {
  const first = fold(by === 'title' ? piece.title : surname(piece.composer)).match(/[a-z0-9]/)?.[0]
  return first && first >= 'a' ? first.toUpperCase() : '#'
}

export const byTitle = (a: Findable, b: Findable) =>
  byText(a.title, b.title) || byText(surname(a.composer), surname(b.composer))
export const byComposer = (a: Findable, b: Findable) =>
  byText(surname(a.composer), surname(b.composer)) || byText(a.title, b.title)
