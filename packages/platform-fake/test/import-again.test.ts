import { describe, expect, it } from 'vitest'
import type { ScoreExporter, Transcription, TranscriptionIssue } from '@piano-staff/core'
import { compareScores, importAgain, type NewScoreFile } from '@piano-staff/core/score-edit'
import { memoryScoreStore } from '../src'

const exporter = {
  export: async (f: ArrayBuffer) => [{ name: 'score.musicxml', data: new Uint8Array(f), type: 'x' }],
} as unknown as ScoreExporter

/** A score in 4/4 whose measures hold a note of these many quarters. */
const file = (...quarters: number[]) =>
  new TextEncoder().encode(
    `<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${quarters
      .map(
        (q, i) =>
          `<measure number="${i + 1}">${i ? '' : '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>'}<note><pitch><step>C</step><octave>5</octave></pitch><duration>${q}</duration><voice>1</voice></note></measure>`,
      )
      .join('')}</part></score-partwise>`,
  ).buffer as ArrayBuffer
const read = (maestro: number, unsure: number): Transcription => ({
  maestro,
  lines: [],
  issues: Array.from({ length: unsure }, (_, line): TranscriptionIssue => ({ kind: 'unsure', line, measures: [] })),
})
const again = (quarters: number[], unsure = 0): NewScoreFile => ({
  file: file(...quarters),
  bars: String(quarters.length),
  source: { maestro: 9 },
  transcription: read(9, unsure),
})

// four measures, the third one a beat too long, one line unsure
async function library() {
  const scores = memoryScoreStore()
  const piece = await scores.add(file(4, 4, 5, 4), { title: 'Song', composer: 'Bo', bars: '4', source: { maestro: 8 } })
  await scores.saveTranscription(piece.id, read(8, 1))
  return { piece, scores, compare: (next: NewScoreFile) => compareScores(piece, next, { scores, exporter }) }
}

describe('importing a score again', () => {
  it('compares what can be told about both', async () => {
    const { compare } = await library()
    expect(await compare(again([4, 4, 4, 4]))).toEqual({
      now: { measures: 4, off: 1, unsure: 1, maestro: 8 },
      next: { measures: 4, off: 0, unsure: 0, maestro: 9 },
      edits: 0,
    })
  })

  it.each([
    ['more measures that don’t add up', [4, 5, 5, 4], 0, 'off'],
    ['a measure missing', [4, 4, 4], 0, 'measures'],
    ['the same measures, more lines unsure', [4, 4, 5, 4], 2, 'unsure'],
    ['the same measures and lines', [4, 4, 5, 4], 1, undefined],
    ['more lines unsure, but the measures add up', [4, 4, 4, 4], 2, undefined],
  ])('%s', async (_, quarters, unsure, worse) => {
    const { compare } = await library()
    expect((await compare(again(quarters as number[], unsure as number))).worse).toBe(worse)
  })

  it('a MusicXML file is compared by its measures alone', async () => {
    const { compare } = await library()
    const { next, worse } = await compare({ file: file(4, 4, 4, 4), bars: '4', source: 'file' })
    expect(next).toEqual({ measures: 4, off: 0 })
    expect(worse).toBeUndefined()
  })

  it('replaces the score alone, and undo brings all of the old one back', async () => {
    const { piece, scores } = await library()
    await scores.update(piece.id, { patch: [] })
    const taken = await importAgain(piece.id, again([4, 4, 4, 4]), scores)
    expect(taken.piece).toMatchObject({ id: piece.id, title: 'Song', composer: 'Bo', source: { maestro: 9 }, edits: 0 })
    expect(await scores.transcription(piece.id)).toMatchObject({ maestro: 9 })
    expect(await taken.undo()).toMatchObject({ source: { maestro: 8 }, scoreHash: piece.scoreHash, edits: 1 })
    expect(await scores.transcription(piece.id)).toMatchObject({ maestro: 8 })
  })
})
