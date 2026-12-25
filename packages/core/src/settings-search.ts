/** One row of the Settings page as search sees it. */
export interface SearchableSetting<Category extends string = string> {
  id: string
  category: Category
  label: string
  /** the help line under the label */
  help?: string
  /** the labels of its choices ("System", "Light", "Dark") */
  options?: readonly string[]
  /** other words that find it, not shown ("reader", "PDF") */
  keywords?: readonly string[]
}

/** Where a row's first match sits, to highlight: `[start, end)` in its label
 * or, when the label has none, in its help line. */
export interface SettingHighlight {
  in: 'label' | 'help'
  start: number
  end: number
}

export interface SettingsSearch<Category extends string> {
  /** the matching rows, in the order given, with their highlight (none when
   * only an option matched) */
  matches: Map<string, SettingHighlight | undefined>
  /** matching rows per category; categories without a match are absent */
  counts: Partial<Record<Category, number>>
}

// lower case without accents, one character per character, so positions in
// the folded text are positions in the original
const foldChar = (c: string) =>
  c
    .normalize('NFD')
    // combining marks; no Unicode property escapes, which the phone runtime lacks
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
const fold = (text: string) =>
  [...text].map((c) => (foldChar(c).length === 1 ? foldChar(c) : c)).join('')

function firstMatch(
  text: string | undefined,
  word: string,
): [number, number] | undefined {
  if (!text) return undefined
  const at = fold(text).indexOf(word)
  return at < 0 ? undefined : [at, at + word.length]
}

/** The settings where every word of `query` appears in the label, the help
 * line, an option label or a keyword, case and accents ignored. The highlight marks the
 * first word's first place in the label, else in the help line. */
export function searchSettings<Category extends string>(
  settings: readonly SearchableSetting<Category>[],
  query: string,
): SettingsSearch<Category> {
  const words = fold(query).split(/\s+/).filter(Boolean)
  const matches = new Map<string, SettingHighlight | undefined>()
  const counts: Partial<Record<Category, number>> = {}
  for (const s of settings) {
    const haystack = fold(
      [s.label, s.help ?? '', ...(s.options ?? []), ...(s.keywords ?? [])].join('\n'),
    )
    if (words.length === 0 || !words.every((w) => haystack.includes(w)))
      continue
    const inLabel = firstMatch(s.label, words[0]!)
    const inHelp = inLabel ? undefined : firstMatch(s.help, words[0]!)
    const at = inLabel ?? inHelp
    matches.set(
      s.id,
      at && { in: inLabel ? 'label' : 'help', start: at[0], end: at[1] },
    )
    counts[s.category] = (counts[s.category] ?? 0) + 1
  }
  return { matches, counts }
}
