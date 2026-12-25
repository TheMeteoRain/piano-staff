import { describe, expect, it } from 'vitest'
import type { ScoreExporter } from '@piano-staff/core'
import {
  addNote,
  diffScore,
  newScoreXml,
  pieceFile,
  readMusicXml,
  saveDetails,
  startCaret,
} from '@piano-staff/core/score-edit'
import { memoryScoreStore } from '../src'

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
  export: async (f: ArrayBuffer) => [{ name: 'score.musicxml', data: new Uint8Array(f), type: 'x' }],
} as unknown as ScoreExporter
const original = readMusicXml(xml)
const patch = diffScore(
  original,
  addNote(original, startCaret(), [{ step: 'G', octave: 4 }], { type: 'half', dots: 0 }).score,
)
const text = (b?: ArrayBuffer) => new TextDecoder().decode(b)

describe('saveDetails', () => {
  async function library() {
    const scores = memoryScoreStore()
    const { id } = await scores.add(file, { title: 'Song', composer: '', bars: '1', source: 'file' })
    await scores.update(id, { patch })
    return { id, stores: { scores, exporter } }
  }
  const key = { fifths: 1, mode: 'major' } as const

  it('corrects the score as one patch on top of the saved ones', async () => {
    const { id, stores: s } = await library()
    const saved = await saveDetails(id, { record: { title: 'Aria', arranger: 'Bo' }, correction: { key, tempo: 80 } }, s)
    expect(saved).toMatchObject({
      kind: 'saved',
      piece: { title: 'Aria', arranger: 'Bo', edits: 2, facts: { key: 'G major', time: '4/4', tempo: { bpm: 80 } } },
    })
    const now = text(await pieceFile((await s.scores.get(id))!, s))
    expect(now).toContain('<fifths>1</fifths>')
    expect(now).toContain('<step>G</step>')
  })

  it('says how many measures are thrown off before saving, and saves when asked again', async () => {
    const { id, stores: s } = await library()
    // the half note in measure 1; the empty measures are refitted
    const changes = { record: { title: 'Aria' }, correction: { time: [1, 4] as [number, number] } }
    expect(await saveDetails(id, changes, s)).toEqual({ kind: 'off', measures: 1, time: '1/4' })
    expect(await s.scores.get(id)).toMatchObject({ title: 'Song', edits: 1 })
    expect(await saveDetails(id, changes, s, { anyway: true })).toMatchObject({ kind: 'saved', piece: { title: 'Aria', edits: 2 } })
  })

  it('leaves the score alone while the editor holds unsaved edits, and keeps them', async () => {
    const { id, stores: s } = await library()
    const draft = { base: 1, patch, updatedAt: '' }
    await s.scores.saveDraft(id, draft)
    expect(await saveDetails(id, { record: { title: 'Aria' }, correction: { key } }, s)).toEqual({ kind: 'unsaved-edits' })
    expect(await s.scores.get(id)).toMatchObject({ title: 'Song', edits: 1 })
    // the record's own fields leave the draft as it was
    expect(await saveDetails(id, { record: { title: 'Aria' } }, s)).toMatchObject({ kind: 'saved', piece: { title: 'Aria', edits: 1 } })
    expect(await s.scores.draft(id)).toEqual(draft)
  })
})
