import { describe, expect, it } from 'vitest'
import {
  TICKS,
  addNote,
  addSlur,
  applyPatches,
  articulationsIn,
  beamTogether,
  child,
  clearRange,
  copyRange,
  diffScore,
  dynamicAt,
  elements,
  flipStems,
  hairpinAt,
  invertPatch,
  moveToStaff,
  moveToVoice2,
  notesIn,
  parseXml,
  pasteClip,
  rangeNoteIds,
  readMusicXml,
  setDynamic,
  setHairpin,
  startCaret,
  toggleArticulation,
  transposeRange,
  voiceIndex,
  withoutHalfSlurs,
  writeMusicXml,
  type Caret,
  type EditScore,
  type Length,
  type Pitch,
  type Range,
} from '../src/score-edit'

/** A one-part piano score of empty 4/4 measures on two staves. */
function piano(count = 4, fifths = 0): EditScore {
  const rest = (staff: number) =>
    `<note><rest measure="yes"/><duration>8</duration><voice>${staff === 1 ? 1 : 5}</voice><staff>${staff}</staff></note>`
  const measures = Array.from(
    { length: count },
    (_, i) =>
      `<measure number="${i + 1}">${
        i === 0
          ? `<attributes><divisions>2</divisions><key><fifths>${fifths}</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>`
          : ''
      }${rest(1)}<backup><duration>8</duration></backup>${rest(2)}</measure>`,
  )
  return readMusicXml(
    `<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${measures.join('')}</part></score-partwise>`,
  )
}

const P = (s: string): Pitch => ({
  step: s[0] as Pitch['step'],
  octave: Number(s.at(-1)),
  ...(s.includes('#') && { alter: 1 }),
})
const L = (type: Length['type']): Length => ({ type, dots: 0 })

/** Notes written one after another from the caret. */
function write(score: EditScore, caret: Caret, notes: string[], type: Length['type'] = 'quarter') {
  let s = score
  let c = caret
  for (const n of notes) {
    const r = addNote(s, c, [P(n)], L(type))
    s = r.score
    c = { ...r.caret, selected: undefined }
  }
  return s
}

const first: Range = { part: 0, from: 0, to: 0, staves: [1] }
const voice1 = (s: EditScore, m: number, staff = 1) => {
  const measure = s.parts[0]!.measures[m]!
  return measure.voices[voiceIndex(measure, staff, 1)]!
}
const pitched = (s: EditScore, m: number, staff = 1) =>
  voice1(s, m, staff).events.filter((e) => e.notes.some((n) => n.pitch))
const names = (s: EditScore, m: number, staff = 1) =>
  pitched(s, m, staff).map((e) =>
    e.notes.map((n) => `${n.pitch!.step}${n.pitch!.alter === 1 ? '#' : ''}${n.pitch!.octave}`).join('+'),
  )

/** The edit keeps through MusicXML, and its patch turns the score before
 * into the score after and back. */
function keeps(before: EditScore, after: EditScore) {
  const xml = writeMusicXml(after)
  expect(writeMusicXml(readMusicXml(xml))).toBe(xml)
  const patch = diffScore(before, after)
  expect(patch.length).toBeGreaterThan(0)
  expect(writeMusicXml(applyPatches(before, [patch]))).toBe(xml)
  expect(writeMusicXml(applyPatches(after, [invertPatch(patch)]))).toBe(writeMusicXml(before))
  return readMusicXml(xml)
}

const tune = () => write(piano(), startCaret(), ['C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6'])

describe('range edits', () => {
  it('counts the notes of a range and gives their ids', () => {
    const s = tune()
    expect(notesIn(s, { ...first, to: 1 })).toBe(8)
    expect(rangeNoteIds(s, first)).toEqual(pitched(s, 0).map((e) => e.notes[0]!.id))
  })

  it('slurs from the first note of the range to its last, across measures', () => {
    const before = tune()
    const after = keeps(before, addSlur(before, { ...first, to: 1 }))
    const slurs = (m: number, i: number) =>
      pitched(after, m)[i]!.notes[0]!.notations.filter((x) => x.name === 'slur').map((x) => x.attrs.type)
    expect(slurs(0, 0)).toEqual(['start'])
    expect(slurs(1, 3)).toEqual(['stop'])
    expect(slurs(0, 1)).toEqual([])
    // one note is no slur
    const one = write(piano(), startCaret(), ['C5'], 'whole')
    expect(addSlur(one, first)).toBe(one)
  })

  it('adds a dynamic at the start of the first measure, under the staff, in place of one there', () => {
    const before = tune()
    const mf = keeps(before, setDynamic(before, { ...first, from: 1, to: 1 }, 'mf'))
    expect(dynamicAt(mf, { ...first, from: 1, to: 1 })).toBe('mf')
    expect(dynamicAt(mf, first)).toBeUndefined()
    const f = keeps(mf, setDynamic(mf, { ...first, from: 1, to: 1 }, 'f'))
    expect(dynamicAt(f, { ...first, from: 1, to: 1 })).toBe('f')
    expect(f.parts[0]!.measures[1]!.items.filter((i) => i.kind === 'placed')).toHaveLength(1)
    // the lower staff has its own
    expect(dynamicAt(f, { ...first, from: 1, to: 1, staves: [2] })).toBeUndefined()
  })

  it('draws a hairpin from the start of the range to its end', () => {
    const before = tune()
    const after = keeps(before, setHairpin(before, { ...first, to: 1 }, 'crescendo'))
    expect(hairpinAt(after, { ...first, to: 1 })).toBe('crescendo')
    const stop = after.parts[0]!.measures[1]!.items.find((i) => i.kind === 'placed')
    expect(stop?.tick).toBe(4 * TICKS)
    const dim = setHairpin(after, { ...first, to: 1 }, 'diminuendo')
    expect(hairpinAt(dim, first)).toBe('diminuendo')
  })

  it('puts an articulation on every note, and takes it off when all have it', () => {
    const before = tune()
    const on = keeps(before, toggleArticulation(before, first, 'staccato'))
    expect(articulationsIn(on, first)).toEqual(['staccato'])
    expect(articulationsIn(on, { ...first, from: 1, to: 1 })).toEqual([])
    const both = toggleArticulation(on, first, 'accent')
    expect(articulationsIn(both, first)).toEqual(['staccato', 'accent'])
    const off = keeps(both, toggleArticulation(both, first, 'staccato'))
    expect(articulationsIn(off, first)).toEqual(['accent'])
  })

  it('transposes by a step of the key, a semitone with its accidentals, or an octave', () => {
    const before = tune()
    const up = keeps(before, transposeRange(before, first, 'step', 1))
    expect(names(up, 0)).toEqual(['D5', 'E5', 'F5', 'G5'])
    expect(names(up, 1)).toEqual(['G5', 'A5', 'B5', 'C6'])
    const sharp = transposeRange(before, first, 'semitone', 1)
    expect(names(sharp, 0)).toEqual(['C#5', 'D#5', 'F5', 'F#5'])
    expect(pitched(sharp, 0)[0]!.notes[0]!.accidental?.children).toEqual(['sharp'])
    const down = transposeRange(before, first, 'octave', -1)
    expect(names(down, 0)).toEqual(['C4', 'D4', 'E4', 'F4'])
  })

  it('moves the first voice to the second, with rests left in the first', () => {
    const before = tune()
    const after = keeps(before, moveToVoice2(before, first))
    const m = after.parts[0]!.measures[0]!
    const two = m.voices[voiceIndex(m, 1, 2)]!
    expect(two.events.filter((e) => e.notes.some((n) => n.pitch))).toHaveLength(4)
    expect(voice1(after, 0).events.every((e) => !e.notes.some((n) => n.pitch))).toBe(true)
    // a first voice without notes stays as it is
    expect(diffScore(after, moveToVoice2(after, first))).toEqual([])
  })

  it('flips stems, and flips them back', () => {
    const before = write(piano(), startCaret(), ['C4', 'G5'], 'half')
    const once = keeps(before, flipStems(before, first))
    const stems = (s: EditScore) => pitched(s, 0).map((e) => e.stem?.children[0])
    // C4 sits below the middle line (stem up by itself), G5 above
    expect(stems(once)).toEqual(['down', 'up'])
    expect(stems(flipStems(once, first))).toEqual(['up', 'down'])
  })

  it('beams a measure of eighths together', () => {
    const before = write(piano(), startCaret(), ['C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6'], 'eighth')
    const beams = (s: EditScore) => pitched(s, 0).map((e) => e.beams[0]?.children[0])
    expect(beams(before)).toEqual(['begin', 'end', 'begin', 'end', 'begin', 'end', 'begin', 'end'])
    const after = keeps(before, beamTogether(before, first))
    expect(beams(after)).toEqual(['begin', ...Array(6).fill('continue'), 'end'])
  })

  it('moves notes to the staff below and back, staying in their voice', () => {
    const before = tune()
    const down = moveToStaff(before, first, 1)
    keeps(before, down)
    expect(pitched(down, 0).every((e) => e.notes[0]!.staff === 2)).toBe(true)
    const up = moveToStaff(down, first, -1)
    expect(writeMusicXml(up)).toBe(writeMusicXml(before))
    // nothing above the upper staff
    expect(moveToStaff(before, first, -1)).toEqual(before)
  })

  it('clears a range to rests and drops its second voices', () => {
    const before = moveToVoice2(tune(), first)
    const after = keeps(before, clearRange(before, { ...first, to: 1 }))
    expect(names(after, 0)).toEqual([])
    expect(names(after, 1)).toEqual([])
    expect(after.parts[0]!.measures[0]!.voices.filter((v) => v.staff === 1)).toHaveLength(1)
  })

  it('pastes a copy at the caret with new ids, adding measures past the end', () => {
    const before = tune()
    const clip = copyRange(before, { ...first, to: 1 })
    const result = pasteClip(before, { ...startCaret(), measure: 3 }, clip)
    const after = keeps(before, result.score)
    expect(after.parts[0]!.measures).toHaveLength(5)
    expect(names(after, 3)).toEqual(names(before, 0))
    expect(names(after, 4)).toEqual(names(before, 1))
    expect(result.range).toEqual({ part: 0, from: 3, to: 4, staves: [1] })
    const ids = new Set(rangeNoteIds(before, { ...first, to: 1 }))
    expect(rangeNoteIds(after, result.range).some((id) => ids.has(id))).toBe(false)
    // onto the lower staff: the notes keep their pitches there
    const low = pasteClip(before, { ...startCaret(), staff: 2, measure: 2 }, copyRange(before, first))
    expect(names(low.score, 2, 2)).toEqual(names(before, 0))
  })
})

describe('a slur whose first or last note is gone', () => {
  const slurs = (s: EditScore) =>
    s.parts[0]!.measures.flatMap((m) => m.voices.flatMap((v) => v.events))
      .flatMap((e) => e.notes.flatMap((n) => n.notations))
      .filter((x) => x.name === 'slur').map((x) => x.attrs.type)
  const slurred = () => addSlur(tune(), { ...first, to: 1 })

  it('goes too, whichever end was written over or deleted', () => {
    const s = slurred()
    expect(slurs(s)).toEqual(['start', 'stop'])
    const over = addNote(s, startCaret(), [P('G4')], L('quarter')).score
    expect(slurs(over)).toEqual(['stop'])
    expect(slurs(withoutHalfSlurs(s, over))).toEqual([])
    const cleared = clearRange(s, { ...first, from: 1, to: 1 })
    expect(slurs(withoutHalfSlurs(s, cleared))).toEqual([])
    keeps(s, withoutHalfSlurs(s, over))
  })

  it('stays when a note inside it changes, as do ends the file left alone', () => {
    const s = slurred()
    const inside = clearRange(tune(), first)
    expect(withoutHalfSlurs(tune(), inside)).toBe(inside)
    const alone = addNote(s, startCaret(), [P('G4')], L('quarter')).score
    const again = addNote(alone, startCaret(), [P('A4')], L('quarter')).score
    expect(slurs(withoutHalfSlurs(alone, again))).toEqual(['stop'])
    const second = { ...startCaret(), tick: s.parts[0]!.measures[0]!.voices[0]!.events[0]!.ticks }
    const kept = addNote(s, second, [P('G4')], L('quarter')).score
    expect(slurs(withoutHalfSlurs(s, kept))).toEqual(['start', 'stop'])
  })
})

describe('what a range carries', () => {
  const two = { ...first, to: 1 }
  const slurs = (s: EditScore, m: number) =>
    pitched(s, m).flatMap((e) => e.notes[0]!.notations.filter((x) => x.name === 'slur').map((x) => x.attrs.type))
  // measures 1–2 slurred with a crescendo over them, mf at the start, and a
  // tempo mark and a chord symbol in measure 1
  function marked(): EditScore {
    const s = setHairpin(setDynamic(addSlur(tune(), two), first, 'mf'), two, 'crescendo')
    const [m0, ...rest] = s.parts[0]!.measures
    const tempo = parseXml(
      '<direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>90</per-minute></metronome></direction-type><staff>1</staff></direction>',
    )
    const chord = parseXml(
      '<harmony><root><root-step>C</root-step></root><kind>major</kind><staff>1</staff></harmony>',
    )
    const items = [
      ...m0!.items,
      { kind: 'placed' as const, tick: 0, el: tempo },
      { kind: 'placed' as const, tick: TICKS, el: chord },
    ]
    return { ...s, parts: [{ ...s.parts[0]!, measures: [{ ...m0!, items }, ...rest] }] }
  }
  // each mark of a measure: its direction's kind (and line end), or its name
  const kinds = (s: EditScore, m: number) =>
    s.parts[0]!.measures[m]!.items.flatMap((i) => {
      if (i.kind !== 'placed') return []
      const type = child(i.el, 'direction-type')
      const mark = type && elements(type)[0]
      return [mark ? `${mark.name}${mark.attrs.type ? ` ${mark.attrs.type}` : ''}` : i.el.name]
    })

  it('copies and pastes the slur, dynamic, hairpin and chord symbol, but not the tempo', () => {
    const before = marked()
    expect(kinds(before, 0)).toEqual(['dynamics', 'wedge crescendo', 'metronome', 'harmony'])
    const result = pasteClip(before, { ...startCaret(), measure: 2 }, copyRange(before, two))
    const after = keeps(before, result.score)
    expect(slurs(after, 2)).toEqual(['start'])
    expect(slurs(after, 3)).toEqual(['stop'])
    expect(kinds(after, 2)).toEqual(['dynamics', 'wedge crescendo', 'harmony'])
    expect(kinds(after, 3)).toEqual(['wedge stop'])
    expect(after.parts[0]!.measures[2]!.items.find((i) => i.kind === 'placed' && i.el.name === 'harmony')?.tick).toBe(TICKS)
  })

  it('leaves out lines that cross the range edge, and keeps the notes', () => {
    const before = marked()
    const clip = copyRange(before, first)
    const after = pasteClip(before, { ...startCaret(), measure: 3 }, clip).score
    expect(names(after, 3)).toEqual(names(before, 0))
    expect(slurs(after, 3)).toEqual([])
    expect(kinds(after, 3)).toEqual(['dynamics', 'harmony'])
  })

  it('pastes over the music and marks under it', () => {
    const before = marked()
    const clean = copyRange(tune(), { ...first, from: 2, to: 2 })
    const after = pasteClip(before, startCaret(), clean).score
    expect(slurs(after, 0)).toEqual([])
    // the crescendo crosses the edge of measure 1 and stays; the tempo is the measure's
    expect(kinds(after, 0)).toEqual(['wedge crescendo', 'metronome'])
  })

  it('clears the marks with the notes, but not lines crossing the edge or the measure marks', () => {
    const before = marked()
    const one = keeps(before, clearRange(before, first))
    expect(kinds(one, 0)).toEqual(['wedge crescendo', 'metronome'])
    const both = clearRange(before, two)
    expect(kinds(both, 0)).toEqual(['metronome'])
    expect(kinds(both, 1)).toEqual([])
  })

  it('drops a tie whose other note is outside the copy', () => {
    // a whole note from beat 3 ties into measure 2
    const before = addNote(write(piano(), startCaret(), ['C5', 'D5']), { ...startCaret(), tick: 2 * TICKS }, [P('E5')], L('whole')).score
    expect(pitched(before, 0).at(-1)!.notes[0]!.tieStart).toBe(true)
    const clip = copyRange(before, first)
    const last = clip.measures[0]![0]!.voices[0]!.events.filter((e) => e.notes.some((n) => n.pitch)).at(-1)!.notes[0]!
    expect(last.tieStart).toBeUndefined()
    expect(last.notations.some((x) => x.name === 'tied')).toBe(false)
    // both halves inside: kept
    const whole = copyRange(before, two).measures[0]![0]!.voices[0]!.events.filter((e) => e.notes.some((n) => n.pitch)).at(-1)!.notes[0]!
    expect(whole.tieStart).toBe(true)
  })
})
