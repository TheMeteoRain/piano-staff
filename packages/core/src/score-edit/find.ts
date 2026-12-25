// Find a symbol (DESIGN.md, Score editor › Find a symbol): the catalog
// ranked against what was typed, with what Find makes of the query itself
// (a time, a tempo, a chord, a lyric) first.

import { SYMBOLS, typedSymbol, type ScoreSymbol } from './symbols'

export interface FoundSymbol {
  symbol: ScoreSymbol
  /** the typed letters in its name, `[start, end)`, to set in bold */
  marks: [number, number][]
}

// lower case without accents, one character per character, so positions in
// the folded text are positions in the original
const foldChar = (c: string) => {
  const f = c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  return f.length === 1 ? f : c
}
const fold = (text: string) => [...text].map(foldChar).join('')

// where a word is in a text: at a word's start if it is anywhere there
function place(text: string, word: string): number {
  let at = text.indexOf(word)
  const first = at
  while (at >= 0) {
    if (at === 0 || /[\s·(/.-]/.test(text[at - 1]!)) return at
    at = text.indexOf(word, at + 1)
  }
  return first
}

const startsWord = (text: string, word: string) => {
  const at = place(text, word)
  return at === 0 || (at > 0 && /[\s·(/.-]/.test(text[at - 1]!))
}

/** How well a symbol matches the query's words (lower ranks first), with
 * the marks in its name; undefined when a word matches nowhere. */
function rank(symbol: ScoreSymbol, query: string, words: string[]) {
  const name = fold(symbol.name)
  const rest = fold(`${symbol.kind} ${symbol.words ?? ''} ${symbol.key ?? ''}`)
  const marks: [number, number][] = []
  let starts = true
  let inName = true
  for (const word of words) {
    const at = place(name, word)
    if (at < 0) {
      if (!rest.includes(word)) return undefined
      inName = false
      continue
    }
    marks.push([at, at + word.length])
    if (at > 0 && !/[\s·(/.-]/.test(name[at - 1]!)) starts = false
  }
  const r =
    symbol.key === query || name.startsWith(query)
      ? 0
      : inName && starts
        ? 1
        : inName
          ? 2
          : startsWord(rest, query)
            ? 3
            : 4
  return { rank: r, marks: marks.sort((a, b) => a[0] - b[0]) }
}

/** The symbols that match a query, best first: the one Find reads the
 * query as (a time, a tempo, a chord name, "Lyric …", "Text …"), then the
 * catalog's by how they match (the name starting with it, a word of the
 * name starting with it, the name holding it, its kind or other words
 * holding it as typed, or word by word), in catalog order within each. */
export function findSymbols(query: string, limit = 6): FoundSymbol[] {
  const q = fold(query.trim()).replace(/\s+/g, ' ')
  if (!q) return []
  const words = q.split(' ')
  const found = SYMBOLS.flatMap((symbol, i) => {
    const r = rank(symbol, q, words)
    return r ? [{ symbol, ...r, i }] : []
  }).sort((a, b) => a.rank - b.rank || a.i - b.i)
  const typed = typedSymbol(query)
  const out: FoundSymbol[] = found.map(({ symbol, marks }) => ({ symbol, marks }))
  if (typed && !out.some((f) => f.symbol.id === typed.id))
    out.unshift({ symbol: typed, marks: [] })
  return out.slice(0, limit)
}
