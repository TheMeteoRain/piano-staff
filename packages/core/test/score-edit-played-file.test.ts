import { describe, expect, it } from 'vitest'
import { musicXmlDetails, newPiece, scoreFacts, type ScoreExporter } from '@piano-staff/core'
import {
  addNote,
  diffScore,
  newScoreXml,
  readMusicXml,
  pieceFile,
  exportedFile,
  readMissingFacts,
  withPieceNames,
  savedScore,
  startCaret,
} from '@piano-staff/core/score-edit'

const xml = newScoreXml({
  title: 'Song',
  composer: '',
  fifths: 0,
  mode: 'major',
  beats: 4,
  beatType: 4,
  tempo: 100,
  staves: 1,
  pickup: false,
})
const file = new TextEncoder().encode(xml).buffer as ArrayBuffer
const exporter = {
  export: async (f: ArrayBuffer) => [
    { name: 'score.musicxml', data: new Uint8Array(f), type: 'x' },
  ],
} as unknown as ScoreExporter
const original = readMusicXml(xml)
const edited = addNote(original, startCaret(), [{ step: 'G', octave: 4 }], {
  type: 'half',
  dots: 0,
}).score
const patch = diffScore(original, edited)

function stores(edits: number) {
  const piece = { ...newPiece({ title: 'Song', composer: '', scoreHash: 'h', bars: '1', source: 'file' }), edits }
  const scores = {
    file: async () => file,
    patches: async () => (edits ? [patch] : []),
  }
  return { piece, adapters: { scores, exporter } }
}

const text = (b?: ArrayBuffer) => new TextDecoder().decode(b)
const measures = (s: string) => s.match(/<measure\b/g)?.length

describe('a piece as saved', () => {
  it('is its file when it has no edits', async () => {
    const { piece, adapters } = stores(0)
    expect(await pieceFile(piece, adapters)).toBe(file)
  })

  it('applies the saved patches, and trims empty measures as played', async () => {
    const { piece, adapters } = stores(1)
    const saved = text(await pieceFile(piece, adapters))
    expect(saved).toContain('<step>G</step>')
    expect(measures(saved)).toBe(32)
    const played = text(await pieceFile(piece, adapters, { played: true }))
    expect(played).toContain('<step>G</step>')
    expect(measures(played)).toBe(1)
    expect((await savedScore(piece, adapters))!.parts[0]!.measures[0]!.voices[0]!.events[0]!.notes[0]!.pitch).toEqual({ step: 'G', octave: 4 })
  })
})

describe('readMissingFacts', () => {
  it('reads the facts of pieces without them, skipping the rest', async () => {
    const { piece, adapters } = stores(0)
    const kept = { ...piece, id: 'kept', facts: { keys: [] } }
    const updates: unknown[] = []
    const scores = {
      ...adapters.scores,
      update: async (id: string, changes: object) => {
        updates.push([id, changes])
        return { ...piece, ...changes }
      },
    }
    const read = await readMissingFacts([piece, kept], { scores, exporter })
    const facts = { key: 'C major', keys: ['C major'], time: '4/4', tempo: { bpm: 100, quarters: 1 } }
    expect(updates).toEqual([[piece.id, { facts }]])
    expect(read).toEqual([{ ...piece, facts }])
  })

  it('keeps empty facts for a missing file and leaves an unreadable one', async () => {
    const { piece } = stores(0)
    const update = async (_: string, changes: object) => ({ ...piece, ...changes })
    const missing = { file: async () => undefined, patches: async () => [], update }
    expect(await readMissingFacts([piece], { scores: missing, exporter })).toEqual([{ ...piece, facts: { keys: [] } }])
    const broken = { ...exporter, export: () => Promise.reject(new Error('no')) }
    const scores = { file: async () => file, patches: async () => [], update }
    expect(await readMissingFacts([piece], { scores, exporter: broken })).toEqual([])
  })
})

describe('the names in an exported file', () => {
  const head = (inner: string) => `<score-partwise version="4.0">${inner}<part-list/></score-partwise>`

  it('are the learner’s: title, composer and arranger, and the credits printing them', () => {
    const xml = head(
      '<work><work-title>Album</work-title></work><movement-title>Old</movement-title><identification><creator type="composer">Bach</creator><creator type="arranger">arr. Ann</creator><rights>free</rights></identification><credit><credit-words>Old</credit-words></credit>',
    )
    const out = withPieceNames(xml, { title: 'New & old', composer: 'J. S. Bach', arranger: 'Bo' })!
    expect(musicXmlDetails(out)).toEqual({ title: 'New & old', composer: 'J. S. Bach' })
    expect(scoreFacts(out)).toMatchObject({ arranger: 'Bo' })
    expect(out).toContain('<work-title>Album</work-title>')
    expect(out).toContain('<credit-words>New &amp; old</credit-words>')
    expect(out.indexOf('Bo')).toBeLessThan(out.indexOf('<rights>'))
    // emptied, the arranger goes; never changed, it stays
    expect(scoreFacts(withPieceNames(xml, { title: 'Old', composer: 'Bach', arranger: '' })!)).toEqual({ keys: [] })
    expect(withPieceNames(xml, { title: 'Old', composer: 'Bach' })).toBeUndefined()
  })

  it('are put in where the file has none', () => {
    const out = withPieceNames(head(''), { title: 'Song', composer: 'Bach', arranger: 'Bo' })!
    expect(musicXmlDetails(out)).toEqual({ title: 'Song', composer: 'Bach' })
    expect(out.indexOf('movement-title')).toBeLessThan(out.indexOf('identification'))
    expect(out.indexOf('identification')).toBeLessThan(out.indexOf('part-list'))
  })

  it('leave the stored file as it is when it says them already', async () => {
    const { piece, adapters } = stores(0)
    const same = head('<movement-title>Song</movement-title>').replace('<part-list/>', '<part-list/><part id="P1"><measure number="1"><note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration></note></measure></part>')
    const stored = new TextEncoder().encode(same).buffer as ArrayBuffer
    const scores = { ...adapters.scores, file: async () => stored }
    expect(await exportedFile(piece, { scores, exporter })).toBe(stored)
    expect(text(await exportedFile({ ...piece, title: 'Other' }, { scores, exporter }))).toContain('Other')
  })
})
