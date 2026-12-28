import { describe, expect, it } from 'vitest'
import {
  TICKS,
  SECTIONS,
  SYMBOLS,
  addGrace,
  addLine,
  addNote,
  addPickup,
  addRest,
  addSign,
  addText,
  applyPatches,
  diffScore,
  elements,
  findSymbols,
  hasNoteMark,
  inSection,
  insertMeasures,
  invertPatch,
  keyName,
  parseChord,
  readMusicXml,
  setBarline,
  setChordSymbol,
  setClef,
  setEnding,
  setKey,
  setLyric,
  setTempo,
  setTime,
  startCaret,
  textOf,
  toTriplet,
  toggleBreak,
  toggleNoteMark,
  typedSymbol,
  voiceIndex,
  writeMusicXml,
  type Attributes,
  type Caret,
  type EditMeasure,
  type EditScore,
  type Length,
  type Pitch,
  type Target,
} from '../src/score-edit'

/** The <print> break before a measure, if any. */
const breakAt = (score: EditScore, measure: number) => {
  const p = score.parts[0]!.measures[measure]?.print
  return p?.attrs['new-page'] === 'yes' ? 'page' : p?.attrs['new-system'] === 'yes' ? 'line' : undefined
}
/** A measure's tick-0 attributes, if any. */
const attributesAt = (m: EditMeasure) =>
  m.items.find((i): i is Attributes => i.kind === 'attributes' && i.tick === 0)

/** A one-part piano score of empty 4/4 measures on two staves, in G. */
function piano(count = 4, fifths = 1): EditScore {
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

function write(score: EditScore, notes: string[], type: Length['type'] = 'quarter') {
  let s = score
  let c: Caret = startCaret()
  for (const n of notes) {
    const r = addNote(s, c, [P(n)], L(type))
    s = r.score
    c = { ...r.caret, selected: undefined }
  }
  return s
}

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

const tune = () => write(piano(), ['C5', 'D5', 'E5', 'F#5', 'G5', 'A5', 'B5', 'C6'])
/** The caret on the second note of the first measure, selected. */
const onSecond: Target = {
  caret: { ...startCaret(), tick: TICKS, selected: { measure: 0, tick: TICKS } },
}
const twoMeasures: Target = {
  caret: startCaret(),
  range: { part: 0, from: 0, to: 1, staves: [1] },
}
const voice1 = (s: EditScore, m: number, staff = 1) => {
  const measure = s.parts[0]!.measures[m]!
  return measure.voices[voiceIndex(measure, staff, 1)]!
}
const notations = (s: EditScore, m: number, i: number) =>
  voice1(s, m).events[i]!.notes[0]!.notations
const placedIn = (s: EditScore, m: number) =>
  s.parts[0]!.measures[m]!.items.flatMap((i) => (i.kind === 'placed' ? [i] : []))
const symbol = (id: string) => SYMBOLS.find((s) => s.id === id)!

describe('marks on notes', () => {
  it('toggles an articulation, an ornament or a fermata on the caret’s note', () => {
    const before = tune()
    const staccato = { group: 'articulations' as const, name: 'staccato' }
    const after = keeps(before, toggleNoteMark(before, onSecond, staccato))
    expect(hasNoteMark(after, onSecond, staccato)).toBe(true)
    const group = notations(after, 0, 1).find((x) => x.name === 'articulations')!
    expect(elements(group).map((x) => x.name)).toEqual(['staccato'])
    expect(notations(after, 0, 0)).toEqual([])
    expect(writeMusicXml(toggleNoteMark(after, onSecond, staccato))).toBe(writeMusicXml(before))

    const trill = keeps(before, symbol('ornament-trill-mark').apply!(before, onSecond).score)
    expect(notations(trill, 0, 1)[0]!.name).toBe('ornaments')
    const fermata = keeps(before, symbol('articulation-fermata').apply!(before, onSecond).score)
    expect(notations(fermata, 0, 1)[0]!.name).toBe('fermata')
  })

  it('puts a mark on every note of a range, and takes it off when all have it', () => {
    const before = tune()
    const accent = { group: 'articulations' as const, name: 'accent' }
    const after = keeps(before, toggleNoteMark(before, twoMeasures, accent))
    expect(hasNoteMark(after, twoMeasures, accent)).toBe(true)
    expect(voice1(after, 1).events.every((e) => e.notes[0]!.notations.length === 1)).toBe(true)
  })

  it('gives a note one fingering, a second replacing the first', () => {
    const before = tune()
    const one = keeps(before, symbol('fingering-1').apply!(before, onSecond).score)
    const three = keeps(one, symbol('fingering-3').apply!(one, onSecond).score)
    const technical = notations(three, 0, 1).find((x) => x.name === 'technical')!
    expect(elements(technical).map((x) => textOf(x))).toEqual(['3'])
  })

  it('arpeggiates every note of a chord', () => {
    const chord = addNote(piano(), startCaret(), [P('C4'), P('E4'), P('G4')], L('half')).score
    const at: Target = { caret: { ...startCaret(), selected: { measure: 0, tick: 0 } } }
    const after = keeps(chord, symbol('ornament-arpeggio').apply!(chord, at).score)
    expect(
      voice1(after, 0).events[0]!.notes.map((n) => n.notations.map((x) => x.name)),
    ).toEqual([['arpeggiate'], ['arpeggiate'], ['arpeggiate']])
  })

  it('sets the lyric of a note, and takes it off with no words', () => {
    const before = tune()
    const la = keeps(before, setLyric(before, onSecond, 'la'))
    const lyric = voice1(la, 0).events[1]!.lyrics[0]!
    expect(textOf(lyric, 'text')).toBe('la')
    const lo = keeps(la, setLyric(la, onSecond, 'lo'))
    expect(voice1(lo, 0).events[1]!.lyrics).toHaveLength(1)
    expect(writeMusicXml(setLyric(lo, onSecond, ' '))).toBe(writeMusicXml(before))
  })

  it('keeps the lyric of a note written over, and not of one a rest replaces', () => {
    const la = setLyric(tune(), onSecond, 'la')
    // half as long: the word stays with the note, the rest after it has none
    const over = voice1(addNote(la, onSecond.caret, [{ step: 'A', octave: 4 }], { type: 'eighth', dots: 0 }).score, 0)
    expect(over.events[1]!.notes[0]!.pitch?.step).toBe('A')
    expect(over.events.flatMap((e, i) => e.lyrics.map((l) => [i, textOf(l, 'text')]))).toEqual([[1, 'la']])
    const rest = voice1(addRest(la, onSecond.caret, { type: 'quarter', dots: 0 }).score, 0)
    expect(rest.events.flatMap((e) => e.lyrics)).toEqual([])
  })

  it('leaves a rest without marks', () => {
    const empty = piano()
    expect(toggleNoteMark(empty, { caret: startCaret() }, { name: 'fermata' })).toBe(empty)
  })
})

describe('tuplets and grace notes', () => {
  it('makes the caret’s quarter a triplet of eighths in its time', () => {
    const before = tune()
    const { score, caret } = toTriplet(before, onSecond)
    const after = keeps(before, score)
    const events = voice1(after, 0).events
    expect(events).toHaveLength(6)
    expect(events.slice(1, 4).map((e) => [e.ticks, e.length.type, e.length.tuplet?.actual])).toEqual([
      [TICKS / 3, 'eighth', 3],
      [TICKS / 3, 'eighth', 3],
      [TICKS / 3, 'eighth', 3],
    ])
    expect(events[1]!.notes[0]!.notations.map((x) => x.attrs.type)).toEqual(['start'])
    expect(events[3]!.notes[0]!.notations.map((x) => x.attrs.type)).toEqual(['stop'])
    expect(events.slice(1, 4).map((e) => e.notes[0]!.pitch?.step)).toEqual(['D', 'D', 'D'])
    expect(events.slice(1, 4).map((e) => e.beams.map((b) => b.children[0]))).toEqual([['begin'], ['continue'], ['end']])
    // an edit elsewhere in the measure keeps them beamed
    const again = addNote(after, { ...startCaret(), tick: 3 * TICKS }, [P('G5')], L('quarter')).score
    expect(voice1(again, 0).events.slice(1, 4).flatMap((e) => e.beams)).toHaveLength(3)
    expect(caret.selected).toEqual({ measure: 0, tick: TICKS })
    // a dotted note or a range is left alone
    expect(toTriplet(before, twoMeasures).score).toBe(before)
  })

  it('puts a grace note a step above before the caret’s note', () => {
    const before = tune()
    const after = keeps(before, addGrace(before, onSecond, true))
    const [, grace, main] = voice1(after, 0).events
    expect(grace!.grace).toEqual({ slash: 'yes' })
    expect(grace!.ticks).toBe(0)
    expect(grace!.notes[0]!.pitch).toEqual({ step: 'E', octave: 5 })
    expect(main!.notes[0]!.pitch?.step).toBe('D')
  })
})

describe('marks at a tick', () => {
  it('adds words and a tempo, a new tempo replacing the old', () => {
    const before = tune()
    const dolce = keeps(before, addText(before, { part: 0, measure: 0, tick: TICKS, staff: 1 }, 'dolce', 'below'))
    expect(placedIn(dolce, 0).map((i) => [i.tick, textOf(i.el.children[0] as never, 'words')])).toEqual([
      [TICKS, 'dolce'],
    ])
    const allegro = keeps(before, setTempo(before, { part: 0, measure: 0 }, 132, 'Allegro'))
    const ninety = keeps(allegro, setTempo(allegro, { part: 0, measure: 0 }, 90))
    const tempos = placedIn(ninety, 0)
    expect(tempos).toHaveLength(1)
    expect(writeMusicXml(ninety)).toContain('<per-minute>90</per-minute>')
    expect(writeMusicXml(ninety)).toContain('<sound tempo="90"/>')
  })

  it('adds a chord symbol, in place of one at the same beat', () => {
    const before = tune()
    expect(parseChord('F#m7/C#')).toMatchObject({ root: 'F', alter: 1, kind: 'minor-seventh', bass: 'C' })
    expect(parseChord('H7')).toBeUndefined()
    const am = keeps(before, setChordSymbol(before, { part: 0, measure: 0, tick: 0, staff: 1 }, 'Am7')!)
    const g = keeps(am, setChordSymbol(am, { part: 0, measure: 0, tick: 0, staff: 1 }, 'G')!)
    const harmony = placedIn(g, 0).filter((i) => i.el.name === 'harmony')
    expect(harmony).toHaveLength(1)
    expect(writeMusicXml(g)).toContain('<root-step>G</root-step>')
  })

  it('adds a segno and a coda over the top staff', () => {
    const before = tune()
    const after = keeps(before, addSign(before, { part: 0, measure: 1 }, 'segno'))
    expect(writeMusicXml(after)).toMatch(/<segno\/>[\s\S]*<sound segno="segno"\/>/)
  })

  it('adds a dynamic at the caret’s note, not the measure’s start', () => {
    const before = tune()
    const after = keeps(before, symbol('dynamic-sfz').apply!(before, onSecond).score)
    expect(placedIn(after, 0).map((i) => i.tick)).toEqual([TICKS])
    expect(writeMusicXml(after)).toContain('<sfz/>')
  })
})

describe('lines', () => {
  it('draws a pedal line and an 8va over the range', () => {
    const before = tune()
    const ped = keeps(before, addLine(before, twoMeasures.range!, 'pedal'))
    expect(placedIn(ped, 0).map((i) => i.tick)).toEqual([0])
    expect(placedIn(ped, 1).map((i) => i.tick)).toEqual([4 * TICKS])
    const ottava = keeps(before, addLine(before, twoMeasures.range!, '8va'))
    expect(writeMusicXml(ottava)).toContain('<octave-shift type="down" size="8" number="1"/>')
  })

  it('adds a hairpin over the caret’s measure with no selection', () => {
    const before = tune()
    const after = keeps(before, symbol('hairpin-crescendo').apply!(before, onSecond).score)
    expect(placedIn(after, 0).map((i) => i.tick)).toEqual([0, 4 * TICKS])
  })
})

describe('measure marks', () => {
  it('changes the clef of one staff from a measure', () => {
    const before = tune()
    const after = keeps(before, setClef(before, 0, 1, 2, { sign: 'G', line: 2 }))
    expect(attributesAt(after.parts[0]!.measures[1]!)?.clefs).toEqual([
      { sign: 'G', line: 2, number: 2, attrs: {} },
    ])
  })

  it('changes the key and sets the accidentals again up to the next key', () => {
    const before = tune()
    // F#5 in G major shows none; in C major it needs a sharp
    expect(voice1(before, 0).events[3]!.notes[0]!.accidental).toBeUndefined()
    const after = keeps(before, setKey(before, 0, 0))
    expect(attributesAt(after.parts[0]!.measures[0]!)?.keys).toEqual([{ fifths: 0, attrs: {} }])
    expect(textOf(voice1(after, 0).events[3]!.notes[0]!.accidental)).toBe('sharp')
    expect(voice1(after, 0).events[3]!.notes[0]!.pitch).toEqual({ step: 'F', alter: 1, octave: 5 })
  })

  it('changes the time, refitting the rests of the measures after it', () => {
    const before = tune()
    const after = keeps(before, setTime(before, 2, 3, 4))
    const third = after.parts[0]!.measures[2]!
    expect(attributesAt(third)?.times[0]).toMatchObject({ beats: '3', beatType: '4' })
    expect(third.voices.map((v) => v.events.reduce((s, e) => s + e.ticks, 0))).toEqual([
      3 * TICKS,
      3 * TICKS,
    ])
    // a measure fuller than the new bar stays as it is
    const full = setTime(before, 0, 3, 4)
    expect(voice1(full, 0).events).toHaveLength(4)
    expect(voice1(full, 1).events).toHaveLength(4)
  })

  it('adds repeats, barlines and endings to every part', () => {
    const before = tune()
    const start = keeps(before, setBarline(before, 0, 'start-repeat'))
    expect(writeMusicXml(start)).toMatch(
      /<barline location="left">\s*<bar-style>heavy-light<\/bar-style>\s*<repeat direction="forward"\/>/,
    )
    const end = keeps(start, setBarline(start, 1, 'end-repeat'))
    const volta = keeps(end, setEnding(end, 1, 1, 1))
    const right = volta.parts[0]!.measures[1]!.barlines.find((b) => b.attrs.location === 'right')!
    expect(elements(right).map((x) => x.name)).toEqual(['bar-style', 'ending', 'repeat'])
    const final = keeps(volta, setBarline(volta, 1, 'final'))
    const last = final.parts[0]!.measures[1]!.barlines.find((b) => b.attrs.location === 'right')!
    expect(elements(last).map((x) => x.name)).toEqual(['bar-style', 'ending'])
  })

  it('toggles a line or page break', () => {
    const before = tune()
    const line = keeps(before, toggleBreak(before, 2, 'line'))
    expect(breakAt(line, 2)).toBe('line')
    const page = keeps(line, toggleBreak(line, 2, 'page'))
    expect(breakAt(page, 2)).toBe('page')
    expect(writeMusicXml(toggleBreak(page, 2, 'page'))).toBe(writeMusicXml(before))
  })

  it('puts in an empty measure after the caret’s, numbering on', () => {
    const before = tune()
    const { score, caret } = insertMeasures(before, startCaret(), 0)
    const after = keeps(before, score)
    expect(after.parts[0]!.measures.map((m) => m.attrs.number)).toEqual(['1', '2', '3', '4', '5'])
    expect(after.parts[0]!.measures[1]!.voices).toHaveLength(2)
    expect(caret.measure).toBe(1)
  })

  it('puts in a one-beat pickup that takes the key, time and clefs', () => {
    const before = tune()
    const { score } = addPickup(before, startCaret())
    const after = keeps(before, score)
    const [pickup, first] = after.parts[0]!.measures
    expect(pickup!.attrs).toEqual({ number: '0', implicit: 'yes' })
    expect(attributesAt(pickup!)?.keys[0]?.fifths).toBe(1)
    expect(attributesAt(first!)).toBeUndefined()
    expect(pickup!.voices[0]!.events.reduce((s, e) => s + e.ticks, 0)).toBe(TICKS)
    expect(first!.attrs.number).toBe('1')
    expect(addPickup(after, startCaret()).score).toBe(after)
  })
})

describe('the catalog', () => {
  it('fills every palette section, each symbol with a name, a kind and a sample', () => {
    for (const section of SECTIONS) expect(inSection(section).length).toBeGreaterThan(0)
    expect(new Set(SYMBOLS.map((s) => s.id)).size).toBe(SYMBOLS.length)
    for (const s of SYMBOLS) {
      expect(s).toMatchObject({ name: expect.stringMatching(/./), kind: expect.stringMatching(/./) })
      expect(!!s.apply !== !!s.typed).toBe(true)
    }
    expect(keyName(2)).toEqual({ major: 'D major', minor: 'B minor', count: '2 sharps' })
    expect(keyName(-1).count).toBe('1 flat')
  })

  it('adds every symbol at the caret and over a range, keeping through MusicXML', () => {
    const before = tune()
    for (const s of SYMBOLS) {
      if (!s.apply) continue
      for (const target of [onSecond, twoMeasures]) {
        const after = s.apply(before, target).score
        const xml = writeMusicXml(after)
        expect(writeMusicXml(readMusicXml(xml)), s.id).toBe(xml)
        expect(writeMusicXml(applyPatches(before, [diffScore(before, after)])), s.id).toBe(xml)
      }
    }
  })
})

describe('find', () => {
  it('ranks names that start with the query first, the typed letters marked', () => {
    const found = findSymbols('cre')
    expect(found.slice(0, 3).map((f) => f.symbol.name)).toEqual(['Crescendo', 'cresc.', 'Decrescendo'])
    expect(found[0]!.marks).toEqual([[0, 3]])
    expect(found[2]!.marks).toEqual([[2, 5]])
  })

  it('finds a symbol by its key, its kind or its other words', () => {
    expect(findSymbols('<')[0]!.symbol.id).toBe('hairpin-crescendo')
    expect(findSymbols('3 sharps')[0]!.symbol.name).toBe('A major')
    expect(findSymbols('b minor')[0]!.symbol.name).toBe('D major')
    expect(findSymbols('d major')[0]!.symbol.name).toBe('D major')
    expect(findSymbols('Add measures')[0]!.symbol.id).toBe('action-add-measures')
    expect(findSymbols('transpose').map((f) => f.symbol.name)).toContain('Transpose up a semitone')
    expect(findSymbols('pickup')[0]!.symbol.id).toBe('action-pickup')
    expect(findSymbols('zzz')).toEqual([])
    expect(findSymbols('  ')).toEqual([])
  })

  it('reads times, tempos, chords, lyrics and text from the query', () => {
    expect(findSymbols('6/8')[0]!.symbol.id).toBe('time-6/8')
    expect(findSymbols('7/8')[0]!.symbol.name).toBe('7/8')
    expect(findSymbols('♩ = 90')[0]!.symbol.name).toBe('♩ = 90')
    expect(typedSymbol('90 bpm')?.name).toBe('♩ = 90')
    expect(typedSymbol('q=72')?.name).toBe('♩ = 72')
    expect(typedSymbol('Am7')?.kind).toBe('Chord symbol')
    expect(typedSymbol('Chord F/C')?.name).toBe('F/C')
    expect(typedSymbol('Lyric la')?.kind).toBe('Lyric · under the note')
    expect(typedSymbol('text dolce e legato')?.name).toBe('dolce e legato')
    expect(typedSymbol('0/4')).toBeUndefined()
    expect(typedSymbol('hello')).toBeUndefined()
    const before = tune()
    const seven = typedSymbol('7/8')!.apply!(before, twoMeasures).score
    expect(attributesAt(seven.parts[0]!.measures[0]!)?.times[0]?.beats).toBe('7')
  })
})
