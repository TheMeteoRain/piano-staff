import type { Layout, LoadedScore, PageView } from '../score'

/** Engraves a score and reads its timing. One score is loaded at a time;
 * thumbnails and snippets are drawn beside it and leave it loaded. */
export interface NotationRenderer {
  load(file: ArrayBuffer): Promise<LoadedScore>
  /** SVG of a 1-based page in the given layout. */
  page(page: number, layout: Layout): Promise<string>
  /** SVG of every page of the loaded score, engraved for a view (score.ts,
   * PageView). */
  pages(layout: Layout, view: PageView): Promise<string[]>
  /** Ids of the notes sounding at a time, for highlighting the page. */
  notesAt(timeMs: number): Promise<string[]>
  /** SVG of the first four bars of a score's piano staves (every staff when
   * there is no grand staff), on one line; or of the bars given, first and
   * last in playing order (Measure.index). */
  thumbnail(file: ArrayBuffer, bars?: [number, number]): Promise<string>
  /** SVG of a score's first page as Print prints it. */
  firstPage(file: ArrayBuffer): Promise<string>
  /** How long a score plays as written, repeats included, in ms. Read
   * beside the loaded score, which stays loaded. */
  duration(file: ArrayBuffer): Promise<number>
  /** SVG of a small MEI snippet (a drill staff) on one line, with no
   * margins. */
  snippet(mei: string): Promise<string>
  /** A score as printed (every page engraved for paper, PAPER_VIEW, the
   * pages Print prints), its MEI and its MIDI, for export. Engraved beside
   * the loaded score, which stays loaded. */
  printed(file: ArrayBuffer): Promise<PrintedScore>
  /** The score editor's MusicXML engraved for a view, with no timing or
   * MIDI; replaces the loaded score. */
  engrave(
    musicxml: string,
    view: PageView,
    request: EngraveRequest,
  ): Promise<Engraving<string | null>>
}

/** Where each bar of an engraving is, by its element id: its line of music,
 * counted through the pages, and its 1-based page. */
export type BarPlaces = Record<string, { line: number; page: number }>

/** Engraved pages and where their bars are. A page left null is the same
 * as in the engraving the request said to keep. */
export interface Engraving<Page = string> {
  pages: Page[]
  bars: BarPlaces
}

/** How the score editor engraves its MusicXML: `full` lays out every page
 * (with `keep`, rendering only the pages whose bars changed from that
 * engraving or hold a `dirty` bar); `line` engraves one line on its own
 * (score-edit's lineScore) to splice into its page at once. */
export type EngraveRequest =
  | { mode: 'full'; keep?: { bars: BarPlaces; dirty: string[] } }
  | { mode: 'line' }

export interface PrintedScore {
  pages: string[]
  mei: string
  midi: Uint8Array
}
