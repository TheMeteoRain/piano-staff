// A piece's score as saved and as played: its stored file with its saved
// edits applied, in the editor's model or as a file.
import { pieceDetails } from '../import-score'
import type { Piece, PieceFacts } from '../piece'
import {
  musicXmlDetails,
  scoreCredits,
  scoreFacts,
  type DetailChanges,
  type ScoreCredits,
} from '../piece-details'
import type { ScoreExporter } from '../ports/score-exporter'
import type { ScoreStore } from '../ports/score-store'
import { corrected, measuresThrownOff } from './correct'
import type { EditScore } from './model'
import { readMusicXml } from './musicxml-read'
import { writeMusicXml } from './musicxml-write'
import { trimmedMusicXml } from './new-score'
import { applyPatches, diffScore } from './patch'
import { child, el, elements, parseXml, serializeXml, textOf, type XmlElement } from './xml'

interface Stores {
  scores: Pick<ScoreStore, 'file' | 'patches'>
  exporter: ScoreExporter
}

const bytes = (xml: string) =>
  new TextEncoder().encode(xml).buffer as ArrayBuffer

/** The MusicXML text of a score file (the one inside a compressed .mxl). */
export async function musicXml(file: ArrayBuffer, exporter: ScoreExporter) {
  const [xml] = await exporter.export(file, 'musicxml', {
    name: 'score',
    image: 'png',
  })
  return new TextDecoder().decode(xml!.data)
}

/** What a score file states and names, for showing it. */
export async function readScoreFile(
  file: ArrayBuffer,
  exporter: ScoreExporter,
): Promise<PieceFacts & ScoreCredits> {
  const xml = await musicXml(file, exporter)
  return { ...scoreFacts(xml), ...scoreCredits(xml) }
}

/** A piece as it was added (as Maestro read it, for a transcribed one), in
 * the editor's model; undefined when its file is missing. */
export async function importedScore(
  piece: Piece,
  { scores, exporter }: Stores,
): Promise<EditScore | undefined> {
  const file = await scores.file(piece.scoreHash)
  return file && readMusicXml(await musicXml(file, exporter))
}

/** A piece as saved, in the editor's model: its file with its saved
 * patches applied; undefined when its file is missing. */
export async function savedScore(
  piece: Piece,
  stores: Stores,
): Promise<EditScore | undefined> {
  const { scores } = stores
  const original = await importedScore(piece, stores)
  if (!original) return undefined
  return piece.edits
    ? applyPatches(original, await scores.patches(piece.id))
    : original
}

/**
 * Reads what the scores of pieces without facts state (Piece.facts) and
 * keeps it with each piece, one piece at a time. Resolves to the pieces
 * that got their facts. A piece whose file is missing keeps empty facts;
 * one that can't be read is left for the next time.
 */
export async function readMissingFacts(
  pieces: Piece[],
  stores: Stores & { scores: Pick<ScoreStore, 'update'> },
): Promise<Piece[]> {
  const read: Piece[] = []
  for (const piece of pieces.filter((p) => !p.facts)) {
    try {
      const score = await savedScore(piece, stores)
      const facts = score ? scoreFacts(writeMusicXml(score)) : { keys: [] }
      read.push(await stores.scores.update(piece.id, { facts }))
    } catch (error) {
      console.warn('Could not read the piece’s details', error)
    }
  }
  return read
}

/**
 * A piece's file as saved: its stored file with its saved edits applied.
 * `played` drops the empty measures at its end, as it is practised and
 * exported (a new piece starts with 32; DESIGN.md, Score editor › Measures
 * always add up). The stored file itself when it has no edits and nothing
 * to drop, or when it can't be read; undefined when it is missing.
 */
export async function pieceFile(
  piece: Pick<Piece, 'id' | 'scoreHash' | 'edits'>,
  stores: Stores,
  { played = false } = {},
): Promise<ArrayBuffer | undefined> {
  const file = await stores.scores.file(piece.scoreHash)
  if (!file || (!piece.edits && !played)) return file
  try {
    let xml = await musicXml(file, stores.exporter)
    if (piece.edits)
      xml = writeMusicXml(
        applyPatches(readMusicXml(xml), await stores.scores.patches(piece.id)),
      )
    const trimmed = played ? trimmedMusicXml(xml) : undefined
    return trimmed ? bytes(trimmed) : piece.edits ? bytes(xml) : file
  } catch (error) {
    console.warn('Could not apply the saved edits or trim the score', error)
    return file
  }
}

/** What came of saving a piece's details: saved; measures that would no
 * longer add up to the new time (nothing saved until asked again with
 * `anyway`); or edits not saved in the editor, which a corrected score
 * would leave without the score they were made on. */
export type DetailsSaved =
  | { kind: 'saved'; piece: Piece }
  | { kind: 'off'; measures: number; time: string }
  | { kind: 'unsaved-edits' }

/** Saves what the learner changed in a piece's details: the record's own
 * fields, and a correction of the score as one patch. Fails when the piece
 * is gone or its score can't be read, with nothing saved. */
export async function saveDetails(
  id: string,
  { record, correction }: Pick<DetailChanges, 'record' | 'correction'>,
  { scores, exporter }: { scores: ScoreStore; exporter: ScoreExporter },
  { anyway = false } = {},
): Promise<DetailsSaved> {
  const piece = await scores.get(id)
  if (!piece) throw new Error(`No piece ${id}`)
  if (!correction)
    return {
      kind: 'saved',
      piece: Object.keys(record).length ? await scores.update(id, record) : piece,
    }
  if ((await scores.draft(id))?.base === piece.edits) return { kind: 'unsaved-edits' }
  const before = await savedScore(piece, { scores, exporter })
  if (!before) throw new Error('The score file is missing')
  const after = corrected(before, correction)
  const measures = measuresThrownOff(before, after)
  if (measures && !anyway) return { kind: 'off', measures, time: correction.time!.join('/') }
  const patch = diffScore(before, after)
  return {
    kind: 'saved',
    piece: await scores.update(id, {
      ...record,
      ...(patch.length && { patch, facts: scoreFacts(writeMusicXml(after)) }),
    }),
  }
}

/** The MusicXML with the piece's title, composer and arranger in its
 * header; undefined when it says them already. */
export function withPieceNames(
  xml: string,
  piece: Pick<Piece, 'title' | 'composer' | 'arranger'>,
): string | undefined {
  const { title = '', composer = '' } = musicXmlDetails(xml)
  const was = pieceDetails({ title, composer }, '')
  const { arranger } = piece
  if (
    was.title === piece.title &&
    was.composer === piece.composer &&
    (arranger === undefined || arranger === (scoreFacts(xml).arranger ?? ''))
  )
    return undefined
  const root = parseXml(xml)
  // a child put in after the last of those named, or first
  const put = (parent: XmlElement, item: XmlElement, after: string[]) => {
    const last = elements(parent).filter((c) => after.includes(c.name)).at(-1)
    parent.children.splice(last ? parent.children.indexOf(last) + 1 : 0, 0, item)
  }
  const work = child(root, 'work')
  const named = child(root, 'movement-title') ?? (work && child(work, 'work-title'))
  // the names printed on the page as credits follow
  const credit = (old: string | undefined, name: string) => {
    if (!old) return
    for (const c of elements(root, 'credit'))
      for (const words of elements(c, 'credit-words'))
        if (textOf(words)?.replace(/\s+/g, ' ') === old) words.children = [name]
  }
  credit(title, piece.title)
  if (named) named.children = [piece.title]
  else put(root, el('movement-title', {}, [piece.title]), ['work', 'movement-number'])
  let identification = child(root, 'identification')
  if (!identification)
    put(
      root,
      (identification = el('identification')),
      ['work', 'movement-number', 'movement-title'],
    )
  const creator = (type: string, name: string) => {
    const old = elements(identification, 'creator').filter((c) => c.attrs.type === type)
    credit(textOf(old[0])?.replace(/\s+/g, ' '), name)
    identification.children = identification.children.filter((c) => !old.includes(c as XmlElement))
    if (name) put(identification, el('creator', { type }, [name]), ['creator'])
  }
  if (was.composer !== piece.composer) creator('composer', piece.composer)
  if (arranger !== undefined) creator('arranger', arranger)
  return `<?xml version="1.0" encoding="UTF-8"?>\n${serializeXml(root)}\n`
}

/** A piece's file for an export: as it is played, with the title, composer
 * and arranger the learner gave it. */
export async function exportedFile(piece: Piece, stores: Stores): Promise<ArrayBuffer | undefined> {
  const file = await pieceFile(piece, stores, { played: true })
  if (!file) return file
  try {
    const named = withPieceNames(await musicXml(file, stores.exporter), piece)
    return named ? bytes(named) : file
  } catch (error) {
    console.warn('Could not put the piece’s names in its file', error)
    return file
  }
}
