import { describe, expect, it } from 'vitest'
import {
  addNote,
  addRest,
  addTie,
  addToChord,
  applyPatches,
  clearAtCaret,
  deleteMeasures,
  diffScore,
  history,
  invertPatch,
  moveCaret,
  movePitch,
  newScoreXml,
  readMusicXml,
  setAccidental,
  setLength,
  startCaret,
  writeMusicXml,
  type Caret,
  type EditResult,
  type EditScore,
  type Length,
  type NoteType,
  type Patch,
  type Step,
} from '../src/score-edit'

const fresh = (staves: 1 | 2 = 2) =>
  readMusicXml(
    newScoreXml({
      title: 'Étude',
      composer: '',
      fifths: -2,
      mode: 'major',
      beats: 3,
      beatType: 4,
      tempo: 90,
      staves,
      pickup: false,
    }),
  )

/** A small seeded random number generator (mulberry32), so a failing
 * sequence can be run again. */
function random(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const TYPES: NoteType[] = ['16th', 'eighth', 'quarter', 'half', 'whole']
const STEP_NAMES: Step[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B']

/** A random edit at a random place, as the editor's keys make them. */
function randomEdit(r: () => number, score: EditScore, caret: Caret): EditResult {
  const pick = <T,>(list: readonly T[]) => list[Math.floor(r() * list.length)]!
  const length = (): Length => ({ type: pick(TYPES), dots: r() < 0.2 ? 1 : 0 })
  const pitch = () => ({ step: pick(STEP_NAMES), octave: 3 + Math.floor(r() * 3) })
  const count = score.parts[0]!.measures.length
  switch (Math.floor(r() * 11)) {
    case 0:
    case 1:
    case 2:
      return addNote(score, caret, [pitch()], length())
    case 3:
      return addRest(score, caret, length())
    case 4:
      return addToChord(score, caret, pitch(), length())
    case 5:
      return setLength(score, caret, length())
    case 6:
      return addTie(score, caret, length())
    case 7:
      return r() < 0.5
        ? setAccidental(score, caret, pick([-1, 0, 1]))
        : movePitch(score, caret, pick(['semitone', 'step', 'octave'] as const), pick([1, -1] as const))
    case 8:
      return clearAtCaret(score, caret)
    case 9: {
      const from = Math.floor(r() * count)
      return deleteMeasures(score, caret, from, Math.min(count - 1, from + Math.floor(r() * 3)))
    }
    default: {
      const staff = score.parts[0]!.measures.length && r() < 0.3 ? 2 : caret.staff
      const moved = moveCaret(score, { ...caret, staff }, pick([1, -1] as const), r() < 0.5 ? 'event' : 'measure')
      return { score, caret: { ...moved, voice: r() < 0.15 ? 2 : 1 } }
    }
  }
}

const json = (patches: Patch[]) => JSON.stringify(patches)

describe('patches', () => {
  it('stores a one-note edit as the one measure it changed', () => {
    const before = fresh()
    const { score: after } = addNote(before, startCaret(), [{ step: 'C', octave: 4 }], { type: 'quarter', dots: 0 })
    const patch = diffScore(before, after)
    expect(patch).toHaveLength(1)
    expect(patch[0]).toMatchObject({ op: 'replace', part: 'P1', id: 'm1' })
    expect(JSON.parse(JSON.stringify(patch))).toEqual(patch)
    expect(json([patch]).length).toBeLessThan(6000)
    expect(writeMusicXml(applyPatches(before, [patch]))).toBe(writeMusicXml(after))
    expect(writeMusicXml(applyPatches(after, [invertPatch(patch)]))).toBe(writeMusicXml(before))
  })

  it('keeps a staff marked not printed on a line through an edit and its patch', () => {
    const xml = writeMusicXml(fresh())
      .replace('</attributes>', '</attributes><attributes><staff-details number="1" print-object="no"/></attributes>')
      .replace(/(<measure [^>]*number="2"[^>]*>)/, '$1<attributes><staff-details number="1" print-object="yes"/></attributes>')
    const before = readMusicXml(xml)
    const { score: after } = addNote(before, startCaret(), [{ step: 'C', octave: 4 }], { type: 'quarter', dots: 0 })
    const saved = writeMusicXml(applyPatches(before, [diffScore(before, after)]))
    expect(saved).not.toBe(xml)
    const [first, second] = saved.match(/<measure [\s\S]*?<\/measure>/g)!
    expect(first).toContain('<staff-details number="1" print-object="no"/>')
    expect(second).toContain('<staff-details number="1" print-object="yes"/>')
  })

  it('is empty when nothing changed, and the same for the same edit', () => {
    const before = fresh()
    expect(diffScore(before, before)).toEqual([])
    const edit = () => addNote(before, startCaret(), [{ step: 'E', octave: 4 }], { type: 'half', dots: 0 }).score
    expect(json([diffScore(before, edit())])).toBe(json([diffScore(before, edit())]))
  })

  it('records deleted and added measures and reverses them', () => {
    const before = fresh(1)
    const deleted = deleteMeasures(before, startCaret(), 3, 5).score
    const patch = diffScore(before, deleted)
    expect(patch.filter((c) => c.op === 'delete')).toEqual([
      expect.objectContaining({ op: 'delete', at: 3 }),
    ])
    expect(writeMusicXml(applyPatches(before, [patch]))).toBe(writeMusicXml(deleted))
    const back = applyPatches(deleted, [invertPatch(patch)])
    expect(writeMusicXml(back)).toBe(writeMusicXml(before))
  })

  it('keeps measure numbers out of a delete or an insert', () => {
    // 120 measures of C E G E in two hands, as e2e's long piece
    const hand = (staff: number, octave: number) =>
      ['C', 'E', 'G', 'E']
        .map(
          (s) =>
            `<note><pitch><step>${s}</step><octave>${octave}</octave></pitch><duration>1</duration><voice>${staff === 1 ? 1 : 5}</voice><type>quarter</type><staff>${staff}</staff></note>`,
        )
        .join('')
    const measures = Array.from(
      { length: 120 },
      (_, i) =>
        `<measure number="${i + 1}">${i === 0 ? '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>' : ''}${hand(1, 5)}<backup><duration>4</duration></backup>${hand(2, 3)}</measure>`,
    )
    const long = readMusicXml(
      `<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${measures.join('')}</part></score-partwise>`,
    )
    // measure 2: one delete, and the 118 after it numbered on without a
    // replace each
    const second = deleteMeasures(long, startCaret(), 1, 1).score
    expect(diffScore(long, second).map((c) => c.op)).toEqual(['delete'])
    expect(second.parts[0]!.measures.at(-1)!.attrs.number).toBe('119')
    // measure 1: its time and clefs carry on to measure 2, the one replace
    const first = deleteMeasures(long, startCaret(), 0, 0).score
    const patch = diffScore(long, first)
    expect(patch.map((c) => c.op)).toEqual(['delete', 'replace'])
    expect(JSON.stringify(patch).length).toBeLessThan(10_000)
    const applied = applyPatches(long, [patch])
    expect(writeMusicXml(applied)).toBe(writeMusicXml(first))
    expect(writeMusicXml(applyPatches(first, [invertPatch(patch)]))).toBe(
      writeMusicXml(long),
    )
    expect(applied.parts[0]!.measures.map((m) => m.attrs.number).slice(0, 3)).toEqual(['1', '2', '3'])
  })

  it('refuses a patch that does not fit the score', () => {
    const before = fresh(1)
    const deleted = deleteMeasures(before, startCaret(), 0, 0).score
    const patch = diffScore(before, deleted)
    expect(() => applyPatches(deleted, [patch])).toThrowErrorMatchingInlineSnapshot(`[Error: A patch deletes measures that are not there]`)
  })

  it('replays random edits from the original, and undo then redo changes nothing', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const r = random(seed)
      const original = fresh(seed % 2 ? 2 : 1)
      let state = { score: original, caret: startCaret() }
      const patches: Patch[] = []
      const h = history(state)
      for (let i = 0; i < 40; i++) {
        const next = randomEdit(r, state.score, state.caret)
        if (next.score !== state.score) {
          patches.push(diffScore(state.score, next.score))
          h.push({ score: next.score, caret: next.caret })
        }
        state = { score: next.score, caret: next.caret }
      }
      const now = writeMusicXml(state.score)
      // the patches are plain JSON: they survive storing
      const stored = JSON.parse(json(patches)) as Patch[]
      expect(writeMusicXml(applyPatches(original, stored)), `seed ${seed}`).toBe(now)
      // one patch from the original says the same
      expect(writeMusicXml(applyPatches(original, [diffScore(original, state.score)]))).toBe(now)

      if (!h.canUndo) continue
      h.undo()
      expect(writeMusicXml(h.redo()!.score), `seed ${seed}`).toBe(now)
      // all the way back is the original, and forward again the edited score
      while (h.canUndo) h.undo()
      expect(writeMusicXml(h.now.score)).toBe(writeMusicXml(original))
      while (h.canRedo) h.redo()
      expect(writeMusicXml(h.now.score)).toBe(now)
    }
  })
})

describe('history', () => {
  const s0 = fresh(1)
  const s1 = addNote(s0, startCaret(), [{ step: 'C', octave: 4 }], { type: 'quarter', dots: 0 }).score
  const s2 = addNote(s1, startCaret(), [{ step: 'D', octave: 4 }], { type: 'quarter', dots: 0 }).score
  const s5 = addRest(s1, startCaret(), { type: 'half', dots: 0 }).score
  const xml = (s?: { score: EditScore }) => s && writeMusicXml(s.score)

  it('undoes and redoes, and a new edit drops the redo', () => {
    const h = history({ score: s0, at: 0 })
    h.push({ score: s1, at: 1 })
    h.push({ score: s2, at: 2 })
    expect(h.undo()).toMatchObject({ at: 1 })
    expect(xml(h.now)).toBe(writeMusicXml(s1))
    expect(h.undo()).toMatchObject({ at: 0 })
    expect(xml(h.now)).toBe(writeMusicXml(s0))
    expect(h.undo()).toBeUndefined()
    expect(h.redo()).toMatchObject({ at: 1 })
    h.push({ score: s5, at: 5 })
    expect(h.canRedo).toBe(false)
    expect(h.now.at).toBe(5)
    expect(h.undo()).toMatchObject({ at: 1 })
  })

  it('records no step for an edit that changes nothing', () => {
    const h = history({ score: s0 })
    h.push({ score: { ...s0 } })
    expect(h.canUndo).toBe(false)
  })
})
