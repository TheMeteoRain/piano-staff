// A piece's details as an import reads them (title, composer, key, time,
// tempo): from a MusicXML file, a PDF's text, or what the photo reader
// reads while it transcribes. What the learner types always wins over
// what is read (DESIGN.md, Import from photos › Piece details).
import { keyName } from './import-score'
import { scoreKeys } from './keys'
import { scoreLevel } from './level'
import { instrumentName } from './instruments'
import type { Piece, PieceFacts } from './piece'
import { corrected, type CorrectKey, type Correction } from './score-edit/correct'
import { readMusicXml } from './score-edit/musicxml-read'
import { writeMusicXml } from './score-edit/musicxml-write'
import { decode } from './score-edit/xml'

export const DETAIL_FIELDS = ['title', 'composer', 'key', 'time', 'tempo'] as const
export type DetailField = (typeof DETAIL_FIELDS)[number]

/** One detail as a reader reports it: being read on a photo, or read, with
 * where it was read (the photo or page by its 1-based place in the reading,
 * or the line of music). */
export type ReadDetail =
  | { state: 'reading'; photo: number }
  | {
      state: 'read'
      value: string
      photo?: number
      line?: number
      /** where it is printed on the photo's first page (x0, y0, x1, y1), in
       * that page's pixels once a spread is split and a small page enlarged */
      box?: [number, number, number, number]
    }

/** What a reader has read of the details so far; a detail it doesn't read
 * (or didn't find) is absent. */
export type ReadDetails = Partial<Record<DetailField, ReadDetail>>

/** The details' values as a file states them. */
export type DetailValues = Partial<Record<DetailField, string>>

const text = (xml: string, pattern: RegExp) => {
  const raw = xml.match(pattern)?.[1]
  const value = raw && decode(raw.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
  return value || undefined
}

/** Title, composer, and the first key, time and tempo of a MusicXML score:
 * the movement title (the piece itself: a song of a cycle, a movement of a
 * sonata), else the work title, the composer creator, the
 * first key and time signatures, and the first metronome mark (else the
 * first sound tempo, in quarters a minute). */
export function musicXmlDetails(xml: string): DetailValues {
  const out: DetailValues = {}
  const title = text(xml, /<movement-title\b[^>]*>([\s\S]*?)<\/movement-title>/) ?? text(xml, /<work-title\b[^>]*>([\s\S]*?)<\/work-title>/)
  const composer = text(xml, /<creator\b[^>]*type="composer"[^>]*>([\s\S]*?)<\/creator>/)
  const key = xml.match(/<key\b[^>]*>([\s\S]*?)<\/key>/)?.[1]
  const fifths = key && text(key, /<fifths>([^<]*)<\/fifths>/)
  const time = xml.match(/<time\b[^>]*>([\s\S]*?)<\/time>/)?.[1]
  const beats = time && text(time, /<beats>([^<]*)<\/beats>/)
  const beatType = time && text(time, /<beat-type>([^<]*)<\/beat-type>/)
  const perMinute = text(xml, /<per-minute>([^<]*)<\/per-minute>/)
  const sound = xml.match(/<sound\b[^>]*\btempo="([\d.]+)"/)?.[1]
  const bpm = Number(perMinute ?? sound)
  if (title) out.title = title
  if (composer) out.composer = composer
  if (fifths !== undefined) {
    const name = keyName(Number(fifths), key && text(key, /<mode>([^<]*)<\/mode>/))
    if (name) out.key = name
  }
  if (beats && beatType) out.time = `${beats}/${beatType}`
  if (bpm > 0) out.tempo = `${Math.round(bpm)} bpm`
  return out
}

// beat units' lengths in quarters, and the ones BeatUnit draws
const BEAT_UNITS: Record<string, number> = { '16th': 0.25, eighth: 0.5, quarter: 1, half: 2, whole: 4 }
const DRAWN = [0.5, 0.75, 1, 1.5, 2, 3]

/** The arranger's name: some files hold a note about the file there instead
 * ("Transcribed by … Source: https://…"), which names no arranger, or
 * "Arr. by" or "Transcribed for piano by" before the name. */
function arrangerName(xml: string) {
  const value = text(xml, /<creator\b[^>]*type="arranger"[^>]*>([\s\S]*?)<\/creator>/)
  if (!value || /https?:|www\./i.test(value)) return
  return value.replace(/^((arr\.|arranged|transcribed)( for .+?)? by|arr\.):? +/i, '')
}

/** What a MusicXML score states at its start: the arranger's name, the
 * first key and time signatures (as musicXmlDetails reads them), and the
 * first metronome mark in its beat unit, else the first sound tempo in
 * quarters. A beat unit with no note drawn for it counts in quarters. Its
 * level is estimated from the notes. */
export function scoreFacts(xml: string): PieceFacts {
  const { key, time } = musicXmlDetails(xml)
  const arranger = arrangerName(xml)
  const metronome = xml.match(/<metronome\b[^>]*>([\s\S]*?)<\/metronome>/)?.[1] ?? ''
  const perMinute = Number(text(metronome, /<per-minute>([^<]*)<\/per-minute>/))
  const unit = BEAT_UNITS[text(metronome, /<beat-unit>([^<]*)<\/beat-unit>/) ?? 'quarter'] ?? 1
  const quarters = unit * (metronome.includes('<beat-unit-dot') ? 1.5 : 1)
  const sound = Number(xml.match(/<sound\b[^>]*\btempo="([\d.]+)"/)?.[1])
  const tempo =
    perMinute > 0
      ? DRAWN.includes(quarters)
        ? { bpm: Math.round(perMinute), quarters }
        : { bpm: Math.round(perMinute * quarters), quarters: 1 }
      : sound > 0
        ? { bpm: Math.round(sound), quarters: 1 }
        : undefined
  const level = scoreLevel(xml)
  return {
    ...(arranger && { arranger }),
    ...(key && { key }),
    keys: scoreKeys(xml),
    ...(time && { time }),
    ...(tempo && { tempo }),
    ...(level !== undefined && { level }),
  }
}

/** Who and what a MusicXML score names besides its facts. */
export interface ScoreCredits {
  words?: string
  translation?: string
  instruments?: string
  rights?: string
}

/** The names in a MusicXML score's header: who wrote and translated the
 * words, its instruments in English, and its rights. */
export function scoreCredits(xml: string): ScoreCredits {
  const creators = (types: string) =>
    [...xml.matchAll(new RegExp(`<creator\\b[^>]*type="(?:${types})"[^>]*>([^<]*)<`, 'g'))]
  const list = (found: RegExpMatchArray[], say = (name: string): string | undefined => name) =>
    [...new Set(found.map((m) => say(decode(m[1]!).trim())))]
      .filter(Boolean)
      .join(', ') || undefined
  return {
    words: list(creators('lyricist|poet')),
    translation: list(creators('translator')),
    instruments: list([...xml.matchAll(/<part-name\b[^>]*>([^<]*)</g)], instrumentName),
    rights: list([...xml.matchAll(/<rights\b[^>]*>([^<]*)</g)]),
  }
}

/** A run of text printed on a PDF page, in the page's pixels (y grows
 * down): its left and right edges, its baseline and its font height. */
export interface PdfText {
  text: string
  x: number
  right: number
  y: number
  size: number
}

/** The title and composer printed on a PDF's first page, only where the
 * page makes them plain: the title is the topmost line in the largest
 * type, at least 1.3 times the page's usual text and in its top 40%; the
 * composer is the first line in the top quarter that starts in the right
 * half (engravers set the composer flush right under the title).
 * shortcut: a guess from type size and place; a title page or a title set
 * in two lines gives less, never more. */
export function pdfDetails(texts: PdfText[], width: number, height: number): { title?: string; composer?: string } {
  // runs on one baseline in one size make a line
  const lines: PdfText[] = []
  for (const t of [...texts].filter((t) => t.text.trim()).sort((a, b) => a.y - b.y || a.x - b.x)) {
    const line = lines.find((l) => Math.abs(l.y - t.y) < l.size * 0.3 && Math.abs(l.size - t.size) < l.size * 0.1)
    if (!line) lines.push({ ...t, text: t.text.trim() })
    else {
      line.text += (t.x - line.right > t.size * 0.15 && !/\s$/.test(t.text) ? ' ' : '') + t.text.trim()
      line.right = Math.max(line.right, t.right)
    }
  }
  if (!lines.length) return {}
  const sizes = lines.map((l) => l.size).sort((a, b) => a - b)
  const usual = sizes[Math.floor(sizes.length / 2)]!
  const largest = sizes.at(-1)!
  const title = lines.find((l) => l.size === largest && largest >= usual * 1.3 && l.y < height * 0.4)
  const composer = lines.find(
    (l) => l !== title && l.y < height * 0.25 && l.x > width * 0.55 && twoLetters(l.text),
  )
  return {
    ...(title ? { title: title.text } : {}),
    ...(composer ? { composer: composer.text } : {}),
  }
}

// A letter: cased (Latin, Greek, Cyrillic…) or kana, CJK or Hangul. Spelled
// without \p{L}, which the phone app's V8 (built without ICU) can't compile.
const isLetter = (c: string) =>
  c.toLowerCase() !== c.toUpperCase() || /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(c)
const twoLetters = (text: string) =>
  [...text].some((c, i, all) => isLetter(c) && isLetter(all[i + 1] ?? ''))

/** A detail's field as the learner sees it: the value in it, and what its
 * help line says. */
export interface DetailView {
  value: string
  /** typed: the learner's own; read; reading: being read; missing: not
   * found (or not read by this reader) */
  state: 'typed' | 'read' | 'reading' | 'missing'
  /** the read detail, when there is one */
  read?: Extract<ReadDetail, { state: 'read' }>
  /** a read value that differs from what the learner typed, offered with
   * Use it */
  offer?: string
}

/**
 * A field from what the learner typed (undefined until they type) and what
 * was read. Typed text is never overwritten: a different reading is only
 * offered, and typed text that matches the reading shows as read. Once the reading is over (`reading` false), a detail still
 * being read counts as not found.
 */
export function detailView(typed: string | undefined, read: ReadDetail | undefined, reading = true): DetailView {
  const done = read?.state === 'read' ? read : undefined
  // typed text that matches the reading (or Use it) reads as read
  if (typed !== undefined && done?.value !== typed.trim())
    return { value: typed, state: 'typed', read: done, offer: done?.value }
  if (done) return { value: typed ?? done.value, state: 'read', read: done }
  return { value: '', state: read?.state === 'reading' && reading ? 'reading' : 'missing' }
}

/** "From line 1", "From photo 1", "From page 3": where a detail was read,
 * by the names of the images read ("Photo 1", "Page 3"). */
export function readFrom(read: { photo?: number; line?: number }, names: string[]): string {
  if (read.line) return `From line ${read.line}`
  const name = read.photo ? names[read.photo - 1] : undefined
  return name ? `From ${name[0]!.toLowerCase()}${name.slice(1)}` : 'From the file'
}

const plain = (s: string) => s.trim().toLowerCase().replace(/♯/g, '#').replace(/♭/g, 'b').replace(/\s+/g, ' ')

/** The key a typed key stands for: "G major", "E minor", "F♯ major", "Bb"
 * (major), or "G major or E minor" (either); undefined when it names no
 * key. */
export function typedKey(text: string): CorrectKey | undefined {
  const typed = plain(text)
  const named = /^[a-g][#b]?$/.test(typed) ? `${typed} major` : typed
  for (let fifths = -7; fifths <= 7; fifths++)
    for (const mode of ['major', 'minor', undefined] as const)
      if (plain(keyName(fifths, mode)!) === named) return { fifths, ...(mode && { mode }) }
  return undefined
}

/** A typed time signature, "3/4"; undefined when it isn't one. */
export function typedTime(text: string): [number, number] | undefined {
  const m = /^(\d{1,2})\s*\/\s*(\d{1,2})$/.exec(text.trim())
  const [beats, type] = [Number(m?.[1]), Number(m?.[2])]
  return beats >= 1 && [1, 2, 4, 8, 16, 32].includes(type) ? [beats, type] : undefined
}

/** A typed tempo in beats a minute, "80" or "80 bpm"; undefined when it
 * isn't one. */
export function typedTempo(text: string): number | undefined {
  const bpm = Number(/^(\d{2,3})\s*(bpm)?$/i.exec(text.trim())?.[1])
  return bpm >= 10 && bpm <= 400 ? bpm : undefined
}

/** Every detail of a piece as text, as the Details dialog's fields hold
 * them; empty for one it doesn't have. */
export type DetailTexts = Record<DetailField | 'arranger', string>

/** A piece's arranger: the learner's own, else what its score says. */
export const pieceArranger = (piece: Pick<Piece, 'arranger' | 'facts'>): string =>
  piece.arranger ?? piece.facts?.arranger ?? ''

export const detailTexts = (
  piece: Pick<Piece, 'title' | 'composer' | 'arranger' | 'facts'>,
): DetailTexts => ({
  title: piece.title,
  composer: piece.composer,
  arranger: pieceArranger(piece),
  key: piece.facts?.key ?? '',
  time: piece.facts?.time ?? '',
  tempo: piece.facts?.tempo ? `${piece.facts.tempo.bpm} bpm` : '',
})

/** What the learner changed in a piece's details. */
export interface DetailChanges {
  /** the record's own fields that differ */
  record: Partial<Pick<Piece, 'title' | 'composer' | 'arranger'>>
  /** what changes in the score; none when nothing there differs */
  correction?: Correction
  /** the fields that hold no title, key, time or tempo */
  wrong: DetailField[]
}

/** The changes from a piece's details `was` to those typed. A tempo counts
 * the beat unit the score marks, `quarters` long. */
export function detailChanges(was: DetailTexts, typed: DetailTexts, quarters = 1): DetailChanges {
  const wrong: DetailField[] = []
  const record: DetailChanges['record'] = {}
  const differs = (field: keyof DetailTexts) => typed[field].trim() !== was[field].trim()
  if (!typed.title.trim()) wrong.push('title')
  for (const field of ['title', 'composer', 'arranger'] as const)
    if (differs(field)) record[field] = typed[field].trim()
  const correction: Correction = {}
  if (differs('key')) {
    const key = typedKey(typed.key)
    if (key) correction.key = key
    else wrong.push('key')
  }
  if (differs('time')) {
    const time = typedTime(typed.time)
    if (time) correction.time = time
    else wrong.push('time')
  }
  if (differs('tempo')) {
    const bpm = typedTempo(typed.tempo)
    if (bpm) correction.tempo = bpm * quarters
    else wrong.push('tempo')
  }
  return { record, wrong, ...(Object.keys(correction).length && { correction }) }
}

/**
 * The score with the key, time and tempo the learner typed over what was
 * read, corrected from measure 1 (score-edit/correct.ts). A value the same
 * as the one read, or one that names no key, time or tempo, leaves that
 * part of the score as it was read.
 */
export function withTypedDetails(musicxml: string, typed: DetailValues, read: ReadDetails): string {
  const changed = (field: 'key' | 'time' | 'tempo') => {
    const value = typed[field]?.trim()
    const was = read[field]
    return value && !(was?.state === 'read' && was.value === value) ? value : ''
  }
  const key = typedKey(changed('key'))
  const time = typedTime(changed('time'))
  const bpm = typedTempo(changed('tempo'))
  if (!key && !time && !bpm) return musicxml
  const tempo = bpm && bpm * (scoreFacts(musicxml).tempo?.quarters ?? 1)
  return writeMusicXml(corrected(readMusicXml(musicxml), { key, time, tempo }))
}

/** What a wrong detail's field says. */
export const DETAIL_HELP: Record<DetailField, string> = {
  title: 'Type a title',
  composer: '',
  key: 'Type a key, like G major or E minor',
  time: 'Like 3/4',
  tempo: '10 to 400',
}

/** "4 measures no longer add up to 3/4." */
export const offLine = (measures: number, time: string) =>
  `${measures === 1 ? '1 measure no longer adds' : `${measures} measures no longer add`} up to ${time}.`
