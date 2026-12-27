/** What is counted to see which parts of the app are used: navigation,
 * imports, Shared, finding scores, practice, exercises and export. */
export type UsageName =
  | 'page-opened'
  | 'import-started'
  | 'import-finished'
  | 'import-failed'
  | 'import-cancelled'
  | 'shared-opened'
  | 'shared-added'
  | 'search-used'
  | 'filter-used'
  | 'sort-changed'
  | 'score-opened'
  | 'play-pressed'
  | 'tool-used'
  | 'round-started'
  | 'round-finished'
  | 'flash-cards-opened'
  | 'cheat-sheet-opened'
  | 'exported'
  | 'backed-up'
  | 'restored'

/** Counts one use. `detail` is one of the app's own words (a page, a tool, a
 * format), never what someone typed, a title, a name or a result: the privacy
 * page promises it. */
export type CountUsage = (name: UsageName, detail?: string) => void
