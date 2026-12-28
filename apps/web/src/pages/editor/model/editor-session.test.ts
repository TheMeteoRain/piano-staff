import { createApp, effectScope } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import {
  newPiece,
  type NotationRenderer,
  type Patch,
  type Piece,
  type PieceDraft,
  type ScoreExporter,
  type ScoreStore,
} from '@piano-staff/core'
import {
  addNote,
  newScoreXml,
  writeMusicXml,
} from '@piano-staff/core/score-edit'
import { adaptersKey, type Adapters } from '@/shared/adapters'
import { useEditorSession } from './editor-session'

// the page, for hearing when it goes out of sight
vi.stubGlobal('document', new EventTarget())

// small in-memory stand-ins: the editor only needs these calls
function store() {
  const pieces = new Map<string, Piece>()
  const files = new Map<string, ArrayBuffer>()
  const patches = new Map<string, Patch[]>()
  const drafts = new Map<string, PieceDraft>()
  const scores: Partial<ScoreStore> = {
    async add(file, details) {
      const piece = newPiece({ ...details, scoreHash: String(files.size) })
      files.set(piece.scoreHash, file)
      pieces.set(piece.id, piece)
      return piece
    },
    get: async (id) => pieces.get(id),
    file: async (hash) => files.get(hash),
    async update(id, { patch, ...details }) {
      const piece = pieces.get(id)!
      if (patch) patches.set(id, [...(patches.get(id) ?? []), patch])
      const updated = { ...piece, ...details, edits: piece.edits + (patch ? 1 : 0) }
      pieces.set(id, updated)
      return updated
    },
    patches: async (id) => patches.get(id) ?? [],
    draft: async (id) => drafts.get(id),
    async saveDraft(id, draft) {
      if (draft) drafts.set(id, structuredClone(draft))
      else drafts.delete(id)
    },
  }
  return scores as ScoreStore
}

const exporter = {
  export: async (file: ArrayBuffer) => [
    { name: 'score.musicxml', data: new Uint8Array(file), type: 'x' },
  ],
} as unknown as ScoreExporter

const notation = {
  engrave: async () => ({ pages: ['<svg></svg>'], bars: {} }),
} as unknown as NotationRenderer

function session(scores: ScoreStore) {
  const app = createApp({})
  app.provide(adaptersKey, {
    scores,
    exporter,
    notation,
    practice: { get: async () => undefined },
    preferences: {
      get: () => false,
      set: () => undefined,
      watch: () => () => undefined,
    },
  } as unknown as Adapters)
  // the session's unmount hook needs a component; a scope is enough here
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  return app.runWithContext(() => effectScope().run(useEditorSession)!)
}

async function library() {
  const scores = store()
  const xml = newScoreXml({
    title: 'Song',
    composer: '',
    fifths: 0,
    mode: 'major',
    beats: 4,
    beatType: 4,
    tempo: 100,
    staves: 2,
    pickup: false,
  })
  const piece = await scores.add(new TextEncoder().encode(xml).buffer, {
    title: 'Song',
    composer: '',
    bars: '1',
    source: 'file',
  })
  return { scores, piece }
}

const C4 = { step: 'C' as const, octave: 4 }
const quarter = { type: 'quarter' as const, dots: 0 }

function addC(s: ReturnType<typeof session>) {
  s.apply(addNote(s.score.value!, s.caret.value, [C4], quarter))
}

describe('editor session saving', () => {
  it('saves nothing until Save, then adds one patch and keeps the file', async () => {
    const { scores, piece } = await library()
    const s = session(scores)
    await s.open(piece.id)
    addC(s)
    expect(s.saveState.value).toBe('unsaved')
    expect((await scores.get(piece.id))!.edits).toBe(0)
    expect(await s.save()).toBe(true)
    const saved = (await scores.get(piece.id))!
    expect(saved).toMatchObject({ edits: 1, scoreHash: piece.scoreHash })
    expect(await scores.patches(piece.id)).toHaveLength(1)
    expect(await scores.draft(piece.id)).toBeUndefined()
    expect(s.saveState.value).toBe('saved')

    const again = session(scores)
    await again.open(piece.id)
    expect(writeMusicXml(again.score.value!)).toBe(writeMusicXml(s.score.value!))
  })

  it('keeps the edits and their draft when a save fails, and saves on the next try', async () => {
    const { scores, piece } = await library()
    const update = scores.update
    let failing = true
    scores.update = (...args) =>
      failing ? Promise.reject(new Error('disk full')) : update(...args)
    const s = session(scores)
    await s.open(piece.id)
    addC(s)
    expect(await s.save()).toBe(false)
    expect(s.saveState.value).toBe('failed')
    expect(s.canSave.value).toBe(true)
    expect((await scores.draft(piece.id))?.patch).toBeTruthy()
    // the next edit is unsaved changes again
    addC(s)
    expect(s.saveState.value).toBe('unsaved')
    failing = false
    expect(await s.save()).toBe(true)
    expect(await scores.patches(piece.id)).toHaveLength(1)
  })

  it('keeps unsaved edits as a draft, offered when the piece opens again', async () => {
    const { scores, piece } = await library()
    const s = session(scores)
    await s.open(piece.id)
    addC(s)
    await vi.waitFor(async () =>
      expect(await scores.draft(piece.id)).toMatchObject({ base: 0 }),
    )
    const edited = writeMusicXml(s.score.value!)

    const restored = session(scores)
    await restored.open(piece.id)
    expect(restored.draft.value).toBeDefined()
    restored.restoreDraft()
    expect(writeMusicXml(restored.score.value!)).toBe(edited)
    expect(restored.saveState.value).toBe('unsaved')
    expect(restored.canUndo.value).toBe(true)

    const dropped = session(scores)
    await dropped.open(piece.id)
    await dropped.discard()
    expect(await scores.draft(piece.id)).toBeUndefined()
    expect(writeMusicXml(dropped.score.value!)).not.toBe(edited)
  })

  it('drops the draft once undo brings the score back to as saved', async () => {
    const { scores, piece } = await library()
    const s = session(scores)
    await s.open(piece.id)
    addC(s)
    s.undo()
    expect(s.saveState.value).toBe('saved')
    await vi.waitFor(async () =>
      expect(await scores.draft(piece.id)).toBeUndefined(),
    )
  })

  it('adds a new piece to the library only when it is first saved', async () => {
    const scores = store()
    const details = {
      title: 'Etude',
      composer: '',
      fifths: 0,
      mode: 'major' as const,
      beats: 3,
      beatType: 4,
      tempo: 90,
      staves: 1 as const,
      pickup: false,
    }
    const s = session(scores)
    await s.openNew(details)
    await s.create(details)
    // nothing to lose yet, but something to save
    expect(s.unsaved.value).toBe(false)
    expect(s.canSave.value).toBe(true)
    expect(await scores.draft('new')).toBeUndefined()
    addC(s)
    expect(s.unsaved.value).toBe(true)
    await vi.waitFor(async () =>
      expect((await scores.draft('new'))?.patch).toHaveLength(1),
    )
    // a reload offers the new piece's draft
    const reloaded = session(scores)
    await reloaded.openNew(details)
    expect(reloaded.title.value).toBe('Etude')
    reloaded.restoreDraft()
    expect(writeMusicXml(reloaded.score.value!)).toBe(writeMusicXml(s.score.value!))

    expect(await reloaded.save()).toBe(true)
    const piece = reloaded.piece.value!
    expect(piece).toMatchObject({ title: 'Etude', source: 'new', edits: 1 })
    expect(await scores.draft('new')).toBeUndefined()
    const opened = session(scores)
    await opened.open(piece.id)
    expect(writeMusicXml(opened.score.value!)).toBe(writeMusicXml(s.score.value!))
  })

  it('leaves nothing behind for a new piece not saved', async () => {
    const scores = store()
    const details = {
      title: 'Etude',
      composer: '',
      fifths: 0,
      mode: 'major' as const,
      beats: 4,
      beatType: 4,
      tempo: 90,
      staves: 2 as const,
      pickup: false,
    }
    const s = session(scores)
    await s.openNew(details)
    await s.create(details)
    await s.discard()
    expect(await scores.draft('new')).toBeUndefined()
  })

  it('drops a draft made before a later save', async () => {
    const { scores, piece } = await library()
    const s = session(scores)
    await s.open(piece.id)
    addC(s)
    await vi.waitFor(async () =>
      expect(await scores.draft(piece.id)).toBeDefined(),
    )
    const stale = (await scores.draft(piece.id))!
    await s.save()
    await scores.saveDraft(piece.id, stale)

    const later = session(scores)
    await later.open(piece.id)
    expect(later.draft.value).toBeUndefined()
    await vi.waitFor(async () =>
      expect(await scores.draft(piece.id)).toBeUndefined(),
    )
  })
})
