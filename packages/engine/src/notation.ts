import { decode } from '@piano-staff/core/score-edit'
import {
  keyName,
  PAPER_VIEW,
  STAFF_SPACE_PX,
  type BarPlaces,
  type BeatUnit,
  type EngraveRequest,
  type Engraving,
  type Layout,
  type LoadedScore,
  type Measure,
  type PageView,
  type Part,
  type PrintedScore,
} from '@piano-staff/core'
import type { TimemapEntry, VerovioToolkit } from './toolkit'
import { readMidi } from './midi'
import {
  buildPlayback,
  meterBeat,
  namePlayback,
  withRolledChords,
  scoreBeats,
  type Meter,
} from './playback'
import { drawn } from './safe-svg'

// Engraving options shared by every page; the app shows title and bar
// numbers in its own chrome, so Verovio draws no page header or footer.
// The left margin (about 4.5 staff spaces) holds the brace that Verovio
// draws left of each system after the first.
const BASE_OPTIONS = {
  font: 'Bravura',
  header: 'none',
  footer: 'none',
  svgViewBox: true,
  adjustPageHeight: true,
  pageMarginLeft: 80,
}

// Page layout follows the score's own line breaks wherever the line fits
// the page (breaksSmartSb 0: every encoded break is kept), and breaks by
// itself where a line is too wide or the score has none
const PAGE_BREAKS = { breaks: 'smart', breaksSmartSb: 0 } as const
// On a full A4 page a score with line breaks of its own keeps exactly its
// lines, as printed: a dense line is set tighter rather than split
const PRINTED_BREAKS = { breaks: 'encoded' } as const

// Verovio's staff space is 18 units at scale 100
const STAFF_SPACE_UNITS = 18

// The layout each toolkit is set to, so a page in the same layout is not
// laid out again
const layouts = new WeakMap<VerovioToolkit, string>()
// whether the loaded score has line breaks of its own
const encodedBreaks = new WeakMap<VerovioToolkit, boolean>()

/** The numbers of the staves under the first brace that joins exactly two of
 * them, in the group itself or in one inside it (a piano's brace can stand on
 * a group around its own). */
function bracedPair(mei: string): [number, number] | undefined {
  const open: { brace: boolean; staves: number[] }[] = []
  for (const [tag] of mei.matchAll(
    /<\/?staffGrp\b[^>]*>|<grpSym\b[^>]*>|<staffDef\b[^>]*>/g,
  )) {
    if (tag.startsWith('<staffGrp')) {
      if (!tag.endsWith('/>'))
        open.push({ brace: tag.includes('symbol="brace"'), staves: [] })
    } else if (tag.startsWith('<grpSym')) {
      if (tag.includes('symbol="brace"') && open.length)
        open.at(-1)!.brace = true
    } else if (tag.startsWith('<staffDef')) {
      for (const group of open) group.staves.push(Number(attribute(tag, 'n')))
    } else {
      const { brace, staves } = open.pop() ?? { brace: false, staves: [] }
      if (brace && staves.length === 2) return staves as [number, number]
    }
  }
  return undefined
}

/**
 * The part of each staff, in staff order. The first two staves joined by a
 * brace are the piano: upper staff right hand, lower staff left hand. A score
 * of just two staves is one too when both have a keyboard's sound, treble over
 * bass: some files hold a piano's hands as two parts and don't join them.
 */
export function staffParts(mei: string): Part[] {
  const staffCount = (mei.match(/<staffDef\b/g) ?? []).length
  const parts: Part[] = Array.from({ length: staffCount }, () => 'other')
  const pair = bracedPair(mei)
  if (pair) {
    parts[pair[0] - 1] = 'rh'
    parts[pair[1] - 1] = 'lh'
    return parts
  }
  const keyboard = (clef: string, staff = '') =>
    /\bmidi\.instrnum="[0-7]"/.test(staff) &&
    staff.match(/<clef\b[^>]*\bshape="(\w+)"/)?.[1] === clef
  const [upper, lower] = mei.match(/<staffDef\b[\s\S]*?<\/staffDef>/g) ?? []
  if (staffCount === 2 && keyboard('G', upper) && keyboard('F', lower)) return ['rh', 'lh']
  return parts
}

const attribute = (tag: string, name: string) =>
  tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1]

/** The key the score starts in, from its first key signature ("1f" is one
 * flat) and mode, if any. */
export function scoreKey(mei: string): string | undefined {
  const tag = mei.match(/<keySig\b[^>]*>/)?.[0]
  const sig = tag && attribute(tag, 'sig')?.match(/^(\d)([sf])$|^0$/)
  if (!tag || !sig) return undefined
  const n = sig[1] ? Number(sig[1]) * (sig[2] === 's' ? 1 : -1) : 0
  return keyName(n, attribute(tag, 'mode'))
}

/** The time signature the score starts in: "3/4". */
export function scoreMeter(mei: string): string | undefined {
  const tag = mei.match(/<meterSig\b[^>]*>/)?.[0]
  const count = tag && attribute(tag, 'count')
  const unit = tag && attribute(tag, 'unit')
  return count && unit ? `${count}/${unit}` : undefined
}

/** The time signature of each engraved bar, by its element id, and the beat
 * its tempo is counted in: the time signature's own, or the note a tempo mark
 * names ("♩. = 51", MEI @mm.unit and @mm.dots) until the next one. */
function barMeters(mei: string) {
  const bars = new Map<string, { meter?: Meter; quarters: number }>()
  let meter: Meter | undefined
  let quarters = 1
  let bar: { meter?: Meter; quarters: number } | undefined
  for (const [tag, name] of mei.matchAll(
    /<(measure|meterSig|scoreDef|staffDef|tempo)\b[^>]*>/g,
  )) {
    if (name === 'measure') {
      const id = attribute(tag, 'xml:id')
      if (id) bars.set(id, (bar = { meter, quarters }))
      continue
    }
    const count = Number(
      attribute(tag, name === 'meterSig' ? 'count' : 'meter.count'),
    )
    const unit = Number(
      attribute(tag, name === 'meterSig' ? 'unit' : 'meter.unit'),
    )
    const mmUnit = Number(attribute(tag, 'mm.unit'))
    if (name === 'tempo' && mmUnit) {
      const dots = Number(attribute(tag, 'mm.dots') ?? 0)
      quarters = (4 / mmUnit) * (2 - 0.5 ** dots)
      // a tempo mark sits inside its bar, which was already counted
      if (bar) bar.quarters = quarters
    } else if (count && unit) {
      meter = { count, unit }
      quarters = meterBeat(count, unit)
    }
  }
  return bars
}

/** The beat unit of each played bar's stretch of the score, in document
 * order (`barMeters`); bars without one count quarters. */
export function beatUnits(mei: string, measures: Measure[]): BeatUnit[] {
  const bars = barMeters(mei)
  const units: BeatUnit[] = []
  for (const m of measures) {
    const quarters = bars.get(m.id)?.quarters ?? 1
    if (units.at(-1)?.quarters !== quarters)
      units.push({ timeMs: m.startMs, quarters })
  }
  return units
}

function headerText(mei: string, pattern: RegExp): string {
  const m = mei.match(pattern)
  return m
    ? decode(m[1]!.replace(/<[^>]+>/g, ' '))
        .replace(/\s+/g, ' ')
        .trim()
    : ''
}

/** MEI where a text run made only of SMuFL characters (the private use
 * area), such as a "pp" typed in a music text font, is marked as SMuFL,
 * which Verovio draws with the music font. */
function withSmuflText(mei: string): string {
  return mei.replace(
    /<rend\b([^>]*)>(\s*[\uE000-\uF8FF][\s\uE000-\uF8FF]*)<\/rend>/g,
    (_, attributes: string, text: string) =>
      `<rend${attributes.replace(/\s*fontfam="[^"]*"/, '')} glyph.auth="smufl">${text}</rend>`,
  )
}

/** MEI without the instrument name when the score has only one ("Piano"):
 * the app shows the title itself, and the name would indent the first
 * system by the width of a bar. Scores with several instruments keep their
 * names to tell the staves apart. */
function withoutSoloLabel(mei: string): string {
  const scoreDef = mei.match(/<scoreDef\b[\s\S]*?<\/scoreDef>/)?.[0]
  if (!scoreDef || (scoreDef.match(/<label\b/g) ?? []).length !== 1) return mei
  return mei.replace(
    scoreDef,
    scoreDef.replace(/\s*<label(Abbr)?\b[\s\S]*?<\/label(Abbr)?>/g, ''),
  )
}

/** MEI where one part of four staves or more with two treble staves on top is
 * drawn as the players it is (a string quartet, a choir): a bracket, and bar
 * lines that stop at each staff. A score read from photos holds all its staves
 * in one part, which Verovio draws as a piano. */
function withPlayersApart(mei: string): string {
  return mei.replace(
    /(<staffGrp\b[^>]*\bbar\.thru=")true("[^>]*>\s*<grpSym\b[^>]*\bsymbol=")brace("(?:(?!<\/?staffGrp\b)[\s\S])*<\/staffGrp>)/g,
    (group, start: string, symbol: string, rest: string) => {
      const clefs = [...rest.matchAll(/<staffDef\b[\s\S]*?<\/staffDef>/g)].map(
        ([staff]) => staff.match(/<clef\b[^>]*\bshape="(\w+)"/)?.[1],
      )
      return clefs.length > 3 && clefs[0] === 'G' && clefs[1] === 'G'
        ? `${start}false${symbol}bracket${rest}`
        : group
    },
  )
}

/** MEI that plays an end repeat without a start sign from where the repeat
 * before it ended. Verovio goes back to the last start sign, or to the
 * beginning, and plays the section between again. A song keeps Verovio's
 * order: there the way back often leads to a refrain. */
function withRepeatsFromLastEnd(mei: string): string {
  if (/<verse\b/.test(mei)) return mei
  return mei.replace(
    /(<expansion\b[^>]*\bplist=")([^"]*)"/g,
    (_, head: string, plist: string) => {
      const order = plist.trim().split(/\s+/)
      const parts = playedParts(mei, new Set(order.map((ref) => ref.slice(1))))
      const places = order.map((ref) =>
        parts.findIndex(({ id }) => `#${id}` === ref),
      )
      const repeated = new Set<number>()
      const kept: string[] = []
      for (let i = 0; i < order.length; i++) {
        kept.push(order[i]!)
        const end = places[i]!
        // only the first way back is the repeat; a later one is a da capo
        if (!parts[end]?.end || repeated.has(end) || !(places[i + 1]! <= end))
          continue
        repeated.add(end)
        const from = repeatStart(parts, end)
        while (places[i + 1]! < from) i++
      }
      // an ending reached only on the longer way round stays
      const all = new Set(kept).size === new Set(order).size
      return `${head}${(all ? kept : order).join(' ')}"`
    },
  )
}

/** MEI that plays a file of several movements to its end, each with its own
 * repeats and da capo. Verovio knows one jump for the whole file: a da capo goes
 * back to the first bar, no repeat is played after it, and at a Fine the music
 * ends.
 * shortcut: a dal segno or coda in a later movement than the first jump is not
 * played; read their signs here too if learners miss them. */
function withMovements(read: string): string {
  const [expansion] = read.match(/<expansion\b[^>]*>/) ?? []
  if (!expansion) return read
  const bars = markedBars(read)
  const mei = withSectionsAt(
    read,
    bars.flatMap((bar, i) =>
      bar.first || bars[i - 1]?.fine || bars[i - 1]?.capo ? [bar.id] : [],
    ),
  )
  let changed = false
  const moved = mei.replace(
    /(<expansion\b[^>]*\bplist=")([^"]*)("[^>]*>)/,
    (whole, head: string, plist: string, tail: string, at: number) => {
      const parts = playedParts(mei, siblings(mei, at + whole.length))
      const places = plist
        .trim()
        .split(/\s+/)
        .map((ref) => parts.findIndex(({ id }) => `#${id}` === ref))
      const straight = playedThrough(parts, 0, parts.length)
      if (places.includes(-1) || `${places}` === `${straight}`) return whole
      const starts = parts.flatMap(({ bar }, i) => (bars[bar]?.first ? [i] : []))
      const end = (from: number) =>
        starts.find((start) => start > from) ?? parts.length
      // the movement of the first jump; Verovio plays it right, unless it is a
      // da capo that stays in its movement
      const jump = parts.findIndex((part) => barsOf(part, bars).some((b) => b.jump))
      const from = starts.filter((start) => start <= jump).at(-1) ?? 0
      const own = starts.length > 1 && !!capoOf(parts, bars, from, end(from))
      const past = jump < 0 ? parts.length : end(from)
      const over = places.findIndex((place) => place >= past)
      const order = own ? [] : places.slice(0, over < 0 ? undefined : over)
      let next = order.length ? Math.max(...order) + 1 : 0
      while (next < parts.length) {
        order.push(...movement(parts, bars, next, end(next)))
        next = end(next)
      }
      changed = `${order}` !== `${places}`
      const refs = order.map((place) => `#${parts[place]!.id}`)
      return `${head}${refs.join(' ')}${tail}`
    },
  )
  return changed ? moved : read
}

interface MarkedBar {
  id: string
  /** a movement begins: the bar numbers start again */
  first: boolean
  fine: boolean
  capo: boolean
  /** any mark that jumps or that a jump goes to */
  jump: boolean
  sign: boolean
}

/** Every bar in written order with the marks that change the order. A song
 * counts as one movement: Verovio keeps its order. */
function markedBars(mei: string): MarkedBar[] {
  const song = /<verse\b/.test(mei)
  let before = 0
  return [...mei.matchAll(/(<measure\b[^>]*>)([\s\S]*?)<\/measure>/g)].map(
    ([, tag, inside], i) => {
      const n = Number(attribute(tag!, 'n'))
      const first = !i || (!song && n <= 1 && before > 1)
      before = n
      const texts = [...inside!.matchAll(/<dir\b[^>]*>([\s\S]*?)<\/dir>/g)].map(
        ([, text]) => text!.replace(/<[^>]*>/g, ' '),
      )
      const capo = texts.some((t) => /\bD\. ?C\.|\bd[ae] capo\b/i.test(t))
      const segno = texts.some((t) => /\bD\. ?S\.|\b[dt]?al segno\b/i.test(t))
      return {
        id: attribute(tag!, 'xml:id') ?? '',
        first,
        fine: !capo && !segno && texts.some((t) => /\bfine\b/i.test(t)),
        capo: capo && !song,
        jump: capo || segno,
        sign: segno || /<repeatMark\b/.test(inside!),
      }
    },
  )
}

const barsOf = ({ bar, bars }: PlayedPart, all: MarkedBar[]) =>
  all.slice(bar, bar + bars)

/** The parts a movement's da capo stands in and ends at. One without a Fine in
 * the file's last movement goes back further: the movement is a trio. */
function capoOf(
  parts: PlayedPart[],
  bars: MarkedBar[],
  from: number,
  to: number,
): { capo: number; fine: number } | undefined {
  const marked = (is: (bar: MarkedBar) => boolean) =>
    parts.findIndex(
      (part, i) => i >= from && i < to && barsOf(part, bars).some(is),
    )
  const capo = marked((b) => b.capo)
  const fine = marked((b) => b.fine)
  if (capo < 0 || marked((b) => b.sign) >= 0) return
  if (fine >= 0 && fine < capo) return { capo, fine }
  return to < parts.length ? { capo, fine: capo } : undefined
}

/** The parts from `from` to before `to`, a movement, in playing order. */
function movement(
  parts: PlayedPart[],
  bars: MarkedBar[],
  from: number,
  to: number,
): number[] {
  // music after a Fine is not a movement of its own
  const jump = bars[parts[from]!.bar]?.first && capoOf(parts, bars, from, to)
  if (!jump) return playedThrough(parts, from, to)
  const again = parts
    .map((_, i) => i)
    .slice(from, jump.fine + 1)
    // no repeats this time: the last of its endings
    .filter((i) => !(parts[i]!.ending && parts[i + 1]?.ending))
  return [
    ...playedThrough(parts, from, jump.capo + 1),
    ...again,
    ...playedThrough(parts, jump.capo + 1, to),
  ]
}

/** MEI with a section beginning at each of these bars, in the order played
 * too. An ending stays whole. */
function withSectionsAt(mei: string, bars: string[]): string {
  if (bars.length < 2) return mei
  const at = new Set(bars)
  const ends = new Map<string, string[]>()
  const open: { id: string; ending: boolean; bars: number }[] = []
  const cut = mei.replace(
    /<(\/?)(section|ending|measure)\b[^>]*>/g,
    (tag, close: string, name: string) => {
      if (name !== 'measure') {
        if (close) open.pop()
        else if (!tag.endsWith('/>'))
          open.push({
            id: attribute(tag, 'xml:id') ?? '',
            ending: name === 'ending',
            bars: 0,
          })
        return tag
      }
      const part = open.at(-1)
      if (close || !part) return tag
      const inside = part.bars++ > 0 && !part.ending
      if (!inside || !at.has(attribute(tag, 'xml:id') ?? '')) return tag
      const more = ends.get(part.id) ?? []
      const id = `${part.id}-${more.length + 2}`
      ends.set(part.id, [...more, id])
      return `</section><section xml:id="${id}">${tag}`
    },
  )
  return cut.replace(
    /(<expansion\b[^>]*\bplist=")([^"]*)"/g,
    (_, head: string, plist: string) =>
      `${head}${plist
        .trim()
        .split(/\s+/)
        .flatMap((ref) => [
          ref,
          ...(ends.get(ref.slice(1)) ?? []).map((id) => `#${id}`),
        ])
        .join(' ')}"`,
  )
}

/** The ids of the sections and endings beside the element that ends at `at`,
 * after it. */
function siblings(mei: string, at: number): Set<string> {
  const ids = new Set<string>()
  const tags = /<(\/?)(?:section|ending)\b[^>]*>/g
  tags.lastIndex = at
  let depth = 0
  for (let m = tags.exec(mei); m && depth >= 0; m = tags.exec(mei)) {
    const [tag, close] = m
    if (close) depth--
    else if (!tag.endsWith('/>')) {
      if (!depth) ids.add(attribute(tag, 'xml:id') ?? '')
      depth++
    }
  }
  return ids
}

/** The parts from `from` to before `to` as they are played, each repeat once
 * more with its next ending. */
function playedThrough(parts: PlayedPart[], from: number, to: number): number[] {
  const order: number[] = []
  for (let i = from; i < to; i++) {
    order.push(i)
    if (!parts[i]!.end) continue
    let body = i + 1
    if (parts[i]!.ending) {
      // the last ending goes on
      if (!parts[i + 1]?.ending) continue
      while (parts[body - 1]?.ending) body--
    }
    for (let k = Math.max(from, repeatStart(parts, i)); k < body; k++)
      order.push(k)
  }
  return order
}

interface PlayedPart {
  id: string
  ending: boolean
  /** its first bar, counted from the start of the file, and how many it has */
  bar: number
  bars: number
  /** it begins with a start repeat */
  start: boolean
  /** it ends with an end repeat */
  end: boolean
}

/** The sections and endings with these ids, in written order. */
function playedParts(mei: string, ids: Set<string>): PlayedPart[] {
  const parts: PlayedPart[] = []
  const open: (PlayedPart | undefined)[] = []
  let bar = -1
  for (const [tag, close, name] of mei.matchAll(
    /<(\/?)(section|ending|measure)\b[^>]*>/g,
  )) {
    if (name === 'measure') {
      if (close) continue
      bar++
      const part = open.at(-1)
      if (!part) continue
      if (!part.bars++) part.bar = bar
      const right = attribute(tag, 'right')
      part.start ||= attribute(tag, 'left') === 'rptstart'
      part.end = right === 'rptend' || right === 'rptboth'
    } else if (close) open.pop()
    else if (!tag.endsWith('/>')) {
      const id = attribute(tag, 'xml:id') ?? ''
      const part = ids.has(id)
        ? { id, ending: name === 'ending', bar: 0, bars: 0, start: false, end: false }
        : undefined
      if (part) parts.push(part)
      open.push(part ?? open.at(-1))
    }
  }
  return parts
}

/** Where the repeat that ends with part `end` begins: at its start sign, or
 * after the repeat before it, with all the endings of that one. */
function repeatStart(parts: PlayedPart[], end: number): number {
  const firstEnding = (i: number) => {
    while (parts[i - 1]?.ending) i--
    return i
  }
  let i = parts[end]!.ending ? firstEnding(end) - 1 : end
  while (i > 0 && !parts[i]!.start) {
    const before = parts[i - 1]!.ending ? firstEnding(i - 1) : i - 1
    if (parts.slice(before, i).some((p) => p.end)) break
    i = before
  }
  return Math.max(0, i)
}

// a staff a line doesn't print (a one-staff line in a piano part)
const HIDDEN_STAFF = /<staff-details\b[^>]*\bprint-object="no"/
const EVERY_STAFF = { condense: 'auto', condenseFirstPage: false, systemDivider: 'auto' }
const ENCODED_STAVES = { condense: 'encoded', condenseFirstPage: true, systemDivider: 'none' }

/** Loads a score given as text. Verovio ignores MusicXML's print-object on
 * a staff, so a score with a staff a line doesn't print is loaded again as
 * MEI that hides the empty staves of each line; only then, as that hides
 * every staff with nothing on a line. */
function loadText(tk: VerovioToolkit, text: string): boolean {
  if (!HIDDEN_STAFF.test(text)) {
    tk.setOptions(EVERY_STAFF)
    return tk.loadData(text)
  }
  if (!tk.loadData(text)) return false
  tk.setOptions(ENCODED_STAVES)
  return tk.loadData(tk.getMEI().replace('<scoreDef ', '<scoreDef optimize="true" '))
}

function loadFile(tk: VerovioToolkit, file: ArrayBuffer) {
  const bytes = new Uint8Array(file)
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b // "PK"
  if (isZip) tk.setOptions(EVERY_STAFF)
  const ok = isZip
    ? tk.loadZipDataBuffer(file)
    : loadText(tk, new TextDecoder().decode(bytes))
  if (!ok) throw new Error('This file is not a score Verovio can read')
}

/** Loads a score for engraving as the app shows it; returns its MEI as
 * read from the file and as engraved. */
function prepare(tk: VerovioToolkit, file: ArrayBuffer) {
  tk.setOptions({ ...BASE_OPTIONS, ...PAGE_BREAKS })
  layouts.set(tk, 'page')
  loadFile(tk, file)

  const read = tk.getMEI()
  // SMuFL characters typed in text (a "pp" set in a music text font) are
  // drawn in the music font only when their text is marked as SMuFL
  const mei = withMovements(
    withRepeatsFromLastEnd(
      withPlayersApart(withoutSoloLabel(withSmuflText(read))),
    ),
  )
  if (mei !== read) tk.loadData(mei)
  encodedBreaks.set(tk, /<sb\b/.test(mei))
  return { read, mei }
}

const midiBytes = (tk: VerovioToolkit) =>
  Uint8Array.from(atob(tk.renderToMIDI()), (c) => c.charCodeAt(0))

/** How many of a timemap's entries play at an impossible time: before the
 * start, or earlier than the entry before them. */
export const misplaced = (timemap: TimemapEntry[]) =>
  timemap.filter(
    (e, i) => e.qstamp < 0 || (i > 0 && e.tstamp < timemap[i - 1]!.tstamp - 1),
  ).length

/** MEI without the hidden rests that fill what rounding left of a bar, a 256th
 * or shorter. */
const withoutPadding = (mei: string) =>
  mei.replace(/<space\b[^>]*\/>/g, (tag) =>
    Number(attribute(tag, 'dur') ?? Infinity) >= 256 ? '' : tag,
  )

/** The loaded score's times and the MEI they belong to. Verovio counts them in
 * fractions, which overflow in a long score with padding of many odd lengths:
 * such a score is loaded again without it. */
function timed(tk: VerovioToolkit, mei: string) {
  const read = () => tk.renderToTimemap({ includeMeasures: true })
  const timemap = read()
  const wrong = misplaced(timemap)
  if (!wrong) return { mei, timemap }
  const bare = withoutPadding(mei)
  tk.loadData(bare)
  const again = read()
  if (misplaced(again) * 2 < wrong) return { mei: bare, timemap: again }
  tk.loadData(mei)
  return { mei, timemap }
}

/** Loads a MusicXML (.musicxml or compressed .mxl) or MEI file. */
export function loadScore(tk: VerovioToolkit, file: ArrayBuffer): LoadedScore {
  const { mei, timemap } = timed(tk, prepare(tk, file).mei)
  // the written number of each bar, by element id
  const written = new Map<string, string>()
  for (const [tag] of mei.matchAll(/<measure\b[^>]*>/g)) {
    const id = tag.match(/\bxml:id="([^"]+)"/)?.[1]
    if (id) written.set(id, tag.match(/\bn="([^"]+)"/)?.[1] ?? '')
  }
  // a repeat played again is a copy named "<id>-rend2"; the page shows the
  // original bar and notes
  const engraved = (id: string) => id.replace(/-rend\d+$/, '')
  const measures: Measure[] = timemap
    .filter((e) => e.measureOn)
    .map((e, i) => {
      const id = engraved(e.measureOn!)
      return {
        index: i + 1,
        startMs: e.tstamp,
        id,
        label: written.get(id) || String(i + 1),
      }
    })
  const meters = barMeters(mei)
  const parts = staffParts(mei)
  const onsets = withRolledChords(
    timemap
      .filter((e) => e.on?.length)
      .map((e) => ({ timeMs: e.tstamp, notes: e.on!.map(engraved) })),
    mei,
  )
  const midi = readMidi(midiBytes(tk))
  // MIDI track 0 holds only tempo; tracks 1..n follow the staves
  const trackParts: Part[] = ['other', ...parts]

  return {
    title: headerText(mei, /<title\b[^>]*>([\s\S]*?)<\/title>/),
    composer: headerText(
      mei,
      /<persName\b[^>]*role="composer"[^>]*>([\s\S]*?)<\/persName>/,
    ),
    key: scoreKey(mei),
    meter: scoreMeter(mei),
    pageCount: tk.getPageCount(),
    parts,
    onsets,
    playback: {
      ...namePlayback(
        buildPlayback(
          midi,
          trackParts,
          measures,
          scoreBeats(timemap, (id) => meters.get(engraved(id))?.meter),
        ),
        onsets,
        mei,
      ),
      beatUnits: beatUnits(mei, measures),
    },
  }
}

/** SVG of a 1-based page. "continuous" puts the whole score on one long system. */
export function renderPage(
  tk: VerovioToolkit,
  page: number,
  layout: Layout,
): string {
  if (layouts.get(tk) !== layout) {
    tk.setOptions({
      ...BASE_OPTIONS,
      ...(layout === 'continuous' ? { breaks: 'none' } : PAGE_BREAKS),
    })
    tk.redoLayout()
    layouts.set(tk, layout)
  }
  return drawn(tk, page)
}

function viewOptions(tk: VerovioToolkit, layout: Layout, view: PageView, smaller = 1) {
  const units = (STAFF_SPACE_UNITS / (STAFF_SPACE_PX * view.zoom)) * smaller
  const fullPaper =
    view.width / view.zoom >= PAPER_VIEW.width / PAPER_VIEW.zoom - 1
  return {
    ...BASE_OPTIONS,
    ...(layout === 'continuous'
      ? { breaks: 'none' }
      : fullPaper && encodedBreaks.get(tk)
        ? PRINTED_BREAKS
        : PAGE_BREAKS),
    pageWidth: Math.round(view.width * units),
    pageHeight: Math.round(view.height * units),
    // 0: Verovio numbers the first bar of each system
    mnumInterval: view.barNumbers === 'every' ? 1 : 0,
    svgAdditionalAttribute: ['staff@n', 'measure@n'],
  }
}

/**
 * Every page of the loaded score, engraved for a view: pages as wide and at
 * most as tall as the view, the staff space STAFF_SPACE_PX × zoom when the
 * SVG is drawn at the view's width. Bar numbers show at the start of each
 * line, or over every bar (`view.barNumbers`); staves and bars carry their
 * written number as data-n either way, so the app can mark bars and fade a
 * muted hand.
 * On sheets of paper (`view.sheets`) a score is engraved smaller where a page
 * would be taller than the sheet: its own page breaks can put more lines on a
 * page than a sheet holds at this staff space.
 */
export function renderPages(
  tk: VerovioToolkit,
  layout: Layout,
  view: PageView,
): string[] {
  const options = viewOptions(tk, layout, view)
  const key = JSON.stringify([options, view.sheets])
  if (layouts.get(tk) !== key) {
    tk.setOptions(options)
    tk.redoLayout()
    layouts.set(tk, key)
    if (view.sheets) return fitSheets(tk, view, allPages)
  }
  return allPages(tk)
}

const allPages = (tk: VerovioToolkit) =>
  Array.from({ length: tk.getPageCount() }, (_, i) => drawn(tk, i + 1))

/** How many times the sheet's height the tallest page takes. */
const fullest = (pages: string[], view: PageView) =>
  Math.max(
    ...pages.map((svg) => {
      const [, width, height] = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/)!
      return Number(height) / Number(width) / (view.height / view.width)
    }),
  )

/** The pages `draw` gives, laid out again smaller until none is taller than
 * the sheet. */
function fitSheets(
  tk: VerovioToolkit,
  view: PageView,
  draw: (tk: VerovioToolkit) => string[],
): string[] {
  let pages = draw(tk)
  let smaller = 1
  // wider lines can move marks and so change a page's height a little
  for (let tries = 0; tries < 3; tries++) {
    const over = fullest(pages, view)
    if (over <= 1) break
    smaller *= over * 1.005
    tk.setOptions(viewOptions(tk, 'page', view, smaller))
    tk.redoLayout()
    pages = draw(tk)
  }
  return pages
}

/** A score as printed for export: every page engraved for paper (the
 * pages Print prints), the MEI as read from the file, and the MIDI the
 * app plays. Replaces the loaded score. */
export function printScore(tk: VerovioToolkit, file: ArrayBuffer): PrintedScore {
  // the sketch toolkit keeps the thumbnails' options otherwise, and they
  // keep these
  tk.resetOptions()
  const { read } = prepare(tk, file)
  const midi = midiBytes(tk)
  const pages = renderPages(tk, 'page', PAPER_VIEW)
  tk.resetOptions()
  layouts.delete(tk)
  return { pages, mei: read, midi }
}

// more bars than a printed page holds
const FIRST_PAGE_BARS = 80

/** A score's first page as Print prints it, on its own: the bars after it
 * are not laid out. Replaces the loaded score. */
export function renderFirstPage(tk: VerovioToolkit, file: ArrayBuffer): string {
  tk.resetOptions()
  const { mei } = prepare(tk, file)
  if ((mei.match(/<measure\b/g) ?? []).length > FIRST_PAGE_BARS)
    tk.select({ measureRange: `1-${FIRST_PAGE_BARS}` })
  tk.setOptions(viewOptions(tk, 'page', PAPER_VIEW))
  tk.redoLayout()
  const [svg] = fitSheets(tk, PAPER_VIEW, () => [drawn(tk, 1)])
  tk.resetOptions()
  layouts.delete(tk)
  return svg!
}

/** How long a score plays as written, repeats included. Replaces the loaded
 * score. */
export function scoreDuration(tk: VerovioToolkit, file: ArrayBuffer): number {
  tk.resetOptions()
  prepare(tk, file)
  const ms = tk.renderToTimemap({}).at(-1)?.tstamp ?? 0
  tk.resetOptions()
  layouts.delete(tk)
  return ms
}

/** Where each bar is on engraved pages, read from their SVG; a page given
 * as null takes its bars from `kept` (in its order, its lines counted on). */
export function barPlaces(
  pages: (string | null)[],
  kept: BarPlaces = {},
): BarPlaces {
  const bars: BarPlaces = {}
  let line = -1
  pages.forEach((svg, p) => {
    if (svg === null) {
      let last: number | undefined
      for (const [id, place] of Object.entries(kept)) {
        if (place.page !== p + 1) continue
        if (place.line !== last) line++
        last = place.line
        bars[id] = { line, page: p + 1 }
      }
      return
    }
    for (const system of svg.split('class="system"').slice(1)) {
      line++
      for (const m of system.matchAll(/<g id="([^"]+)" class="measure"/g))
        bars[m[1]!] = { line, page: p + 1 }
    }
  })
  return bars
}

/** What the editor maps an engraved mark to the model by: a direction's
 * staff and beat, a mark's note, an articulation's name. */
const MARK_ATTRIBUTES = [
  ...['dynam', 'hairpin', 'dir', 'tempo', 'harm', 'pedal', 'octave'].flatMap((c) => [
    `${c}@staff`,
    `${c}@tstamp`,
  ]),
  'pedal@dir',
  ...['slur', 'fing', 'trill', 'mordent', 'turn', 'fermata'].map((c) => `${c}@startid`),
  'artic@artic',
]

/**
 * Engraves the score editor's MusicXML for a view, in one of two steps:
 * `full` lays out the whole score in pages as renderPages does, and says
 * which line and page each bar is on; `line` engraves a document of one
 * line (core's lineScore) at the view's width with its breaks kept and the
 * line justified, so its notes sit where a full engraving puts them, in a
 * fraction of the time. Neither reads timing or MIDI. Replaces the loaded
 * score. A score with a single part shows no part name, as loadScore.
 */
export function engrave(
  tk: VerovioToolkit,
  musicxml: string,
  view: PageView,
  mode: 'full' | 'line',
): Engraving
/** With `keep` (the engraving on screen, and the bars edited since), a full
 * engraving renders only the pages that hold an edited bar or whose bars
 * moved; the others come back null. */
export function engrave(
  tk: VerovioToolkit,
  musicxml: string,
  view: PageView,
  mode: 'full',
  keep: { bars: BarPlaces; dirty: string[] },
): Engraving<string | null>
export function engrave(
  tk: VerovioToolkit,
  musicxml: string,
  view: PageView,
  mode: 'full' | 'line',
  keep?: { bars: BarPlaces; dirty: string[] },
): Engraving<string | null> {
  const units = STAFF_SPACE_UNITS / (STAFF_SPACE_PX * view.zoom)
  const fullPaper =
    view.width / view.zoom >= PAPER_VIEW.width / PAPER_VIEW.zoom - 1
  const breaks = /<print\b[^>]*\bnew-(system|page)="yes"/.test(musicxml)
  tk.setOptions({
    ...BASE_OPTIONS,
    ...(mode === 'line'
      ? { ...PRINTED_BREAKS, minLastJustification: 0 }
      : fullPaper && breaks
        ? PRINTED_BREAKS
        : PAGE_BREAKS),
    pageWidth: Math.round(view.width * units),
    pageHeight: Math.round(view.height * units),
    mnumInterval: view.barNumbers === 'every' ? 1 : 0,
    svgAdditionalAttribute: ['staff@n', 'measure@n', 'layer@n', ...MARK_ATTRIBUTES],
  })
  // the next renderPages lays the score out again
  layouts.delete(tk)
  encodedBreaks.set(tk, breaks)
  const solo = (musicxml.match(/<score-part\b/g) ?? []).length === 1
  const xml = solo
    ? musicxml.replace(
        /<part-(name|abbreviation)\b(?![^>]*print-object)/g,
        '<part-$1 print-object="no"',
      )
    : musicxml
  if (!loadText(tk, xml)) throw new Error('Verovio could not read the score')
  if (/<staves>([4-9]|\d\d)</.test(xml)) {
    const mei = tk.getMEI()
    const apart = withPlayersApart(mei)
    if (apart !== mei) tk.loadData(apart)
  }
  if (mode === 'line') {
    const pages = [drawn(tk, 1)]
    return { pages, bars: barPlaces(pages) }
  }
  const count = tk.getPageCount()
  let changed = (_page: number) => true
  if (keep) {
    // the bars on each page now, by the first part's measure ids (the ids
    // the engraving keeps)
    const part = musicxml.match(/<part\b[\s\S]*?<\/part>/)?.[0] ?? ''
    const now = new Map<number, string[]>()
    for (const [, id] of part.matchAll(/<measure\b[^>]*\bid="([^"]+)"/g)) {
      const page = tk.getPageWithElement(id!)
      now.set(page, [...(now.get(page) ?? []), id!])
    }
    const before = new Map<number, string[]>()
    for (const [id, place] of Object.entries(keep.bars))
      before.set(place.page, [...(before.get(place.page) ?? []), id])
    const dirty = new Set(keep.dirty)
    changed = (page) => {
      const bars = now.get(page) ?? []
      return (
        bars.join() !== (before.get(page) ?? []).join() ||
        bars.some((id) => dirty.has(id))
      )
    }
  }
  const pages = Array.from({ length: count }, (_, i) =>
    changed(i + 1) ? drawn(tk, i + 1) : null,
  )
  return { pages, bars: barPlaces(pages, keep?.bars) }
}

/** The SVG id Verovio suffixes its glyph definitions with. */
const svgId = (svg: string) => svg.match(/<svg\b[^>]*\bid="([^"]+)"/)?.[1]

/** The element starting at `start` (a `<g …>`), through its closing tag. */
function groupAt(svg: string, start: number): string {
  const tags = /<g\b[^>]*?(\/?)>|<\/g>/g
  tags.lastIndex = start
  let depth = 0
  for (let m = tags.exec(svg); m; m = tags.exec(svg)) {
    if (m[0] === '</g>') depth--
    else if (!m[1]) depth++
    if (depth === 0) return svg.slice(start, m.index + m[0].length)
  }
  return svg.slice(start)
}

/** The y of a system's first staff line. */
const staffTop = (system: string) =>
  Number(system.match(/class="staff"[^>]*>\s*<path d="M[\d.-]+ ([\d.-]+)/)?.[1])

/**
 * A page with one line replaced by the same line engraved alone (engrave's
 * `line` mode at the page's width): the page's system holding the line's
 * first bar gives way to the line's system, moved to its staff height. The
 * line's glyphs are taken over under the page's names. The page as it was
 * when it has no such line.
 */
export function spliceLine(page: string, line: string): string {
  const firstBar = line.match(/<g id="([^"]+)" class="measure"/)?.[1]
  const lineSystemAt = line.search(/<g id="[^"]+" class="system"/)
  if (!firstBar || lineSystemAt < 0) return page
  const barAt = page.indexOf(`<g id="${firstBar}" class="measure"`)
  if (barAt < 0) return page
  const pageSystemAt = page.lastIndexOf('class="system"', barAt)
  const open = page.lastIndexOf('<g ', pageSystemAt)
  if (pageSystemAt < 0 || open < 0) return page
  const old = groupAt(page, open)
  const [pageId, lineId] = [svgId(page), svgId(line)]
  let fresh = groupAt(line, lineSystemAt)
  let defs = ''
  if (pageId && lineId && pageId !== lineId) {
    fresh = fresh.replaceAll(`-${lineId}"`, `-${pageId}"`)
    // glyphs the page doesn't define yet (an accidental new to the page)
    for (const glyph of line.matchAll(
      /<g id="([^"]+)-[^"]+">\s*<path [^>]*\/>\s*<\/g>/g,
    ))
      if (!page.includes(`id="${glyph[1]}-${pageId}"`))
        defs += glyph[0].replace(`-${lineId}"`, `-${pageId}"`)
  }
  const dy = staffTop(old) - staffTop(fresh)
  const moved = Number.isFinite(dy)
    ? `<g transform="translate(0, ${dy})">${fresh}</g>`
    : fresh
  const out = page.replace(old, () => moved)
  return defs ? out.replace('</defs>', () => `${defs}</defs>`) : out
}

/** MEI without the given staves: their definitions, their bars and every
 * mark attached to them (lyrics, directions, dynamics, slurs). Nor the
 * groups that held only them: Verovio draws nothing at all with an empty one. */
export function withoutStaves(mei: string, staves: number[]): string {
  let left = staves.reduce(
    (out, n) =>
      out
        .replace(
          new RegExp(
            `<staffDef\\b[^>]*\\bn="${n}"[^>]*?(?:/>|>[\\s\\S]*?</staffDef>)`,
            'g',
          ),
          '',
        )
        .replace(
          new RegExp(
            `<staff\\b[^>]*\\bn="${n}"[^>]*?(?:/>|>[\\s\\S]*?</staff>)`,
            'g',
          ),
          '',
        )
        .replace(
          new RegExp(
            `<(\\w+)\\b[^>]*\\bstaff="${n}"[^>]*?(?:/>|>[\\s\\S]*?</\\1>)`,
            'g',
          ),
          '',
        ),
    mei,
  )
  const empty =
    /<staffGrp\b[^>]*>(?:(?!<staffGrp\b|<staffDef\b|<\/staffGrp>)[\s\S])*<\/staffGrp>/g
  // one emptied group can be all another held
  for (let was = ''; staves.length && was !== left; ) {
    was = left
    left = left.replace(empty, '')
  }
  return left
}

/**
 * SVG of the first four bars of the piano staves on one line, for staff
 * thumbnails, or of the bars given (first and last, 1-based). Other staves (a singer's line) are left out; a score without a
 * grand staff keeps every staff. Replaces the loaded score.
 */
export function renderThumbnail(
  tk: VerovioToolkit,
  file: ArrayBuffer,
  bars: [number, number] = [1, 4],
): string {
  tk.setOptions({
    ...BASE_OPTIONS,
    breaks: 'none',
    pageMarginLeft: 0,
    pageMarginRight: 0,
    pageMarginTop: 0,
    pageMarginBottom: 0,
    spacingStaff: 6,
  })
  loadFile(tk, file)
  const mei = tk.getMEI()
  const parts = staffParts(mei)
  const others = parts.includes('rh')
    ? parts.flatMap((p, i) => (p === 'other' ? [i + 1] : []))
    : []
  // at thumbnail size, instrument names, tempo and text directions are noise
  tk.loadData(
    withoutStaves(mei, others).replace(
      /<(label|labelAbbr|tempo|dir)\b[^>]*?(?:\/>|>[\s\S]*?<\/\1>)/g,
      '',
    ),
  )
  tk.select({ measureRange: `${bars[0]}-${bars[1]}` })
  tk.redoLayout()
  layouts.delete(tk)
  return drawn(tk, 1)
}

/** SVG of a small MEI snippet (a drill staff, core's drill-staff.ts) on one
 * line. The margins leave room for two ledger lines above and below, and the
 * staff sits at the same height whatever the notes, so a drill's staff never
 * jumps between questions. Replaces the loaded score. */
export function renderSnippet(tk: VerovioToolkit, mei: string): string {
  tk.setOptions({
    ...BASE_OPTIONS,
    breaks: 'none',
    pageMarginLeft: 0,
    pageMarginRight: 0,
    pageMarginTop: 40,
    pageMarginBottom: 40,
    spacingLinear: 0.2,
    spacingNonLinear: 0.6,
  })
  if (!tk.loadData(mei)) throw new Error('Verovio could not read the snippet')
  layouts.delete(tk)
  return drawn(tk, 1)
}

/** A thumbnail or snippet SVG with its view cropped to its staves and a
 * staff space above and below them, so every thumbnail drawn at the same
 * height per staff space has the same scale. The window's height in staff
 * spaces is the svg's `--spaces`; what lies outside it (ledger lines,
 * slurs) still draws, for the frame to clip. */
export function staffWindow(svg: string): string {
  const outer = svg.match(/<svg viewBox="0 0 ([\d.]+) ([\d.]+)"/)
  const tops = [
    ...svg.matchAll(/class="staff"[^>]*>\s*<path d="M[\d.]+ ([\d.]+)/g),
  ].map((m) => Number(m[1]))
  if (!outer || !tops.length) return svg
  const margin = svg.match(
    /class="page-margin" transform="translate\(([\d.-]+), ([\d.-]+)\)"/,
  )
  const [dx, dy] = [Number(margin?.[1] ?? 0), Number(margin?.[2] ?? 0)]
  // inner units: a staff space is 180, a staff's five lines span four
  const top = Math.min(...tops) + dy - 180
  const bottom = Math.max(...tops) + dy + 4 * 180 + 180
  // the brace left of the staves, with a little room
  const brace = svg.match(/class="grpSym">([\s\S]*?)<\/g>/)?.[1]
  const left = brace
    ? Math.min(
        0,
        Math.min(
          ...[...brace.matchAll(/(-?[\d.]+),/g)].map((m) => Number(m[1])),
        ) +
          dx -
          45,
      )
    : 0
  const width = Number(outer[1]) - left / 10
  return svg
    .replace(
      outer[0],
      `<svg viewBox="${left / 10} ${top / 10} ${width} ${(bottom - top) / 10}" style="--spaces: ${(bottom - top) / 180}"`,
    )
    .replace(
      'class="definition-scale"',
      `class="definition-scale" width="${outer[1]}" height="${outer[2]}" overflow="visible"`,
    )
}

/** Where a snippet's staff lines are, as fractions of its height: the top
 * line of the first staff, the bottom line of the last, and one staff
 * space. */
export function staffLines(
  svg: string,
): { top: number; bottom: number; space: number } | undefined {
  const inner = svg.match(
    /class="definition-scale"[^>]*viewBox="0 0 [\d.]+ ([\d.]+)"/,
  )
  if (!inner) return undefined
  const height = Number(inner[1])
  const dy = Number(
    svg.match(
      /class="page-margin" transform="translate\([\d.-]+, ([\d.-]+)\)"/,
    )?.[1] ?? 0,
  )
  const ys = [
    ...svg.matchAll(
      /class="staff"[^>]*>((?:\s*<path d="M[\d.-]+ [\d.-]+ L[^"]*"[^>]*\/>)+)/g,
    ),
  ]
    .flatMap((m) => [...m[1]!.matchAll(/d="M[\d.-]+ ([\d.-]+)/g)])
    .map((m) => Number(m[1]))
  if (ys.length < 2) return undefined
  return {
    top: (dy + Math.min(...ys)) / height,
    bottom: (dy + Math.max(...ys)) / height,
    space: (ys[1]! - ys[0]!) / height,
  }
}

/** Where each note with an id sits in a snippet's SVG, as fractions of its
 * width and height: the middle of the notehead. Read from the engraving
 * itself, so it works without a DOM (in a worker, or before the SVG is on
 * the page). */
export function notePositions(
  svg: string,
): Record<string, { x: number; y: number }> {
  const outer = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/)
  const inner = svg.match(
    /class="definition-scale"[^>]*viewBox="0 0 ([\d.]+) ([\d.]+)"/,
  )
  if (!outer || !inner) return {}
  const width = Number(inner[1])
  const height = Number(inner[2])
  const margin = svg.match(
    /class="page-margin" transform="translate\(([\d.-]+), ([\d.-]+)\)"/,
  )
  const dx = Number(margin?.[1] ?? 0)
  const dy = Number(margin?.[2] ?? 0)
  // a black notehead is about 1.18 staff spaces (180 units) wide
  const half = 106
  const positions: Record<string, { x: number; y: number }> = {}
  for (const m of svg.matchAll(
    /<g id="([^"]+)" class="note[ "][\s\S]*?class="notehead">\s*<use [^>]*transform="translate\(([\d.-]+), ([\d.-]+)\)/g,
  ))
    positions[m[1]!] = {
      x: (dx + Number(m[2]) + half) / width,
      y: (dy + Number(m[3])) / height,
    }
  return positions
}

/** Ids of the notes sounding at a time, for highlighting. */
export function notesAt(tk: VerovioToolkit, timeMs: number): string[] {
  return tk.getElementsAtTime(Math.round(timeMs)).notes ?? []
}

/**
 * The NotationRenderer's work on two toolkits: `score` holds the loaded
 * score (pages, notes at a time) and `sketch` engraves thumbnails, drill
 * staves and scores for export, so drawing those never replaces the score
 * being practised.
 */
export function engraver(score: VerovioToolkit, sketch: VerovioToolkit) {
  return {
    load: (file: ArrayBuffer) => loadScore(score, file),
    page: (page: number, layout: Layout) => renderPage(score, page, layout),
    pages: (layout: Layout, view: PageView) => renderPages(score, layout, view),
    notesAt: (timeMs: number) => notesAt(score, timeMs),
    thumbnail: (file: ArrayBuffer, bars?: [number, number]) =>
      renderThumbnail(sketch, file, bars),
    firstPage: (file: ArrayBuffer) => renderFirstPage(sketch, file),
    duration: (file: ArrayBuffer) => scoreDuration(sketch, file),
    snippet: (mei: string) => renderSnippet(sketch, mei),
    printed: (file: ArrayBuffer) => printScore(sketch, file),
    engrave: (musicxml: string, view: PageView, request: EngraveRequest) =>
      request.mode === 'line'
        ? engrave(score, musicxml, view, 'line')
        : request.keep
          ? engrave(score, musicxml, view, 'full', request.keep)
          : engrave(score, musicxml, view, 'full'),
  }
}

export type Engraver = ReturnType<typeof engraver>
