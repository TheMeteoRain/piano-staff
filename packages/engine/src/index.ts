// Music engine: score loading, engraving and playback data on top of Verovio.
// Runs anywhere JavaScript runs (browser, worker, Node, WebView); adapters in
// the platform packages decide where.
export {
  loadScore,
  renderPage,
  renderPages,
  engraver,
  renderThumbnail,
  renderSnippet,
  printScore,
  notePositions,
  staffLines,
  staffWindow,
  notesAt,
  staffParts,
  scoreKey,
  scoreMeter,
  meterBeat,
  beatUnits,
  withoutStaves,
  engrave,
  barPlaces,
  spliceLine,
} from './notation'
export type { Engraver } from './notation'
export { markAdded } from './mark-added'
export { drawn } from './safe-svg'
export type { BarPlaces, Engraving } from '@piano-staff/core'
export {
  barIndexAt,
  eventBoxes,
  loopRows,
  measureSheet,
  playheadAt,
  staffLinesAt,
  timeAt,
} from './sheet'
export type { BarBox, EventBox, SheetGeometry, StaffLines } from './sheet'
export { besideLine } from './beside'
export {
  A4,
  measurePages,
  PAGE_GAP,
  PAGE_NUMBER_BOTTOM,
  PAGE_SIDE,
  pageLabel,
  pageScale,
  spreadOf,
  spreadPages,
  TWO_PAGES_AREA,
} from './paper'
export { buildPlayback, quarterBeats, tickClock } from './playback'
export { readMidi } from './midi'
export type { MidiFile, MidiTrack } from './midi'
export type { VerovioToolkit, TimemapEntry } from './toolkit'
