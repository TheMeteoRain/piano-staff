import { describe, expect, it } from 'vitest'
import { readMusicXml, writeMusicXml, TICKS } from '../src/score-edit'

const score = (measures: string, staves = 2) => `<?xml version="1.0"?>
<score-partwise version="3.1">
  <work><work-title>Test</work-title></work>
  <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>2</divisions><key><fifths>-1</fifths><mode>major</mode></key><time><beats>2</beats><beat-type>4</beat-type></time><staves>${staves}</staves>
        <clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>
      ${measures}
    </measure>
  </part>
</score-partwise>`

const note = (pitch: string, duration: number, more = '') =>
  `<note><pitch><step>${pitch[0]}</step><octave>${pitch[1]}</octave></pitch><duration>${duration}</duration>${more}</note>`

describe('readMusicXml', () => {
  it('reads voices, chords, rests and cross-staff notes in ticks', () => {
    const s = readMusicXml(
      score(`
      <direction placement="below"><direction-type><dynamics><p/></dynamics></direction-type><staff>1</staff></direction>
      ${note('C5', 2, '<voice>1</voice><type>quarter</type><staff>1</staff>')}
      ${note('E5', 2, '<chord/><voice>1</voice><type>quarter</type><staff>1</staff>')}
      <note><rest/><duration>2</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
      <backup><duration>4</duration></backup>
      ${note('C3', 1, '<voice>5</voice><type>eighth</type><staff>2</staff>')}
      ${note('G4', 1, '<voice>5</voice><type>eighth</type><staff>1</staff>')}`),
    )
    const [m] = s.parts[0]!.measures
    expect(m!.id).toBe('m1')
    expect(m!.voices.map((v) => [v.voice, v.staff, v.events.length])).toEqual([
      ['1', 1, 2],
      ['5', 2, 2],
    ])
    const [chord, rest] = m!.voices[0]!.events
    expect(chord!.ticks).toBe(TICKS)
    expect(chord!.notes.map((n) => [n.id, n.pitch?.step])).toEqual([
      ['m1n1', 'C'],
      ['m1n2', 'E'],
    ])
    expect(rest!.notes[0]!.rest).toEqual({})
    expect(m!.voices[1]!.events[1]!.notes[0]!.staff).toBe(1)
    expect(m!.items.map((i) => [i.kind, i.tick])).toEqual([
      ['attributes', 0],
      ['placed', 0],
    ])
  })

  it('keeps ids the score has and never repeats one', () => {
    const s = readMusicXml(
      score(
        `${note('C5', 4, '<voice>1</voice>').replace('<note>', '<note id="m1n2">')}
        ${note('D5', 4, '<voice>1</voice>').replace('<note>', '<note id="m1n2">')}`,
        1,
      ),
    )
    expect(
      s.parts[0]!.measures[0]!.voices[0]!.events.map((e) => e.notes[0]!.id),
    ).toEqual(['m1n2', 'm1n2_2'])
  })

  it('turns a gap in a voice into an event of its own', () => {
    const s = readMusicXml(
      score(
        `${note('C5', 2, '<voice>1</voice>')}<backup><duration>2</duration></backup>
        <forward><duration>2</duration><voice>2</voice></forward>${note('A4', 2, '<voice>2</voice>')}`,
        1,
      ),
    )
    const gaps = s.parts[0]!.measures[0]!.voices[1]!.events
    expect(gaps.map((e) => [e.ticks, e.notes.length])).toEqual([
      [TICKS, 0],
      [TICKS, 1],
    ])
  })

  it('reads grace notes, ties and tuplets', () => {
    const s = readMusicXml(
      score(
        `<note><grace slash="yes"/><pitch><step>D</step><octave>5</octave></pitch><voice>1</voice><type>eighth</type></note>
        ${note('C5', 4, '<tie type="start"/><voice>1</voice><type>half</type><notations><tied type="start"/></notations>')}
        <note><rest/><duration>4</duration><voice>2</voice><type>quarter</type><time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification></note>`,
        1,
      ),
    )
    const [grace, tied] = s.parts[0]!.measures[0]!.voices[0]!.events
    expect(grace).toMatchObject({ ticks: 0, grace: { slash: 'yes' } })
    expect(tied!.notes[0]).toMatchObject({
      tieStart: true,
      notations: [{ name: 'tied' }],
    })
    expect(s.parts[0]!.measures[0]!.voices[1]!.events.at(-1)!.length).toEqual({
      type: 'quarter',
      dots: 0,
      tuplet: { actual: 3, normal: 2 },
    })
  })

  it('reads a direction offset in ticks', () => {
    const s = readMusicXml(
      score(
        '<direction><direction-type><words>rit.</words></direction-type><offset>1</offset></direction>',
        1,
      ),
    )
    const placed = s.parts[0]!.measures[0]!.items[1]!
    expect(placed.kind === 'placed' && placed.el.children[1]).toEqual({
      name: 'offset',
      attrs: {},
      children: [String(TICKS / 2)],
    })
  })

  it('rejects timewise MusicXML', () => {
    expect(() => readMusicXml('<score-timewise/>')).toThrow(/partwise/)
  })
})

describe('writeMusicXml', () => {
  it('writes ids, the smallest divisions, and stays the same when read again', () => {
    const xml = writeMusicXml(
      readMusicXml(
        score(`${note('C5', 2, '<voice>1</voice><type>quarter</type><staff>1</staff>')}
        <backup><duration>2</duration></backup>${note('C3', 4, '<voice>5</voice><type>half</type><staff>2</staff>')}`),
      ),
    )
    expect(xml).toContain('<measure id="m1" number="1">')
    expect(xml).toContain('<divisions>1</divisions>')
    expect(xml).toContain('<note id="m1n2">')
    expect(xml).toContain('<work-title>Test</work-title>')
    expect(writeMusicXml(readMusicXml(xml))).toBe(xml)
  })

  // seventeen don't fit in whole ticks, nine and eleven do
  it.each([9, 11, 17])('keeps a bar with a group of %i as long as it was', (n) => {
    const group = Array.from({ length: n }, (_, i) =>
      note(i % 2 ? 'C5' : 'D5', 4, '<voice>1</voice><staff>1</staff>'),
    ).join('')
    const read = readMusicXml(
      score(`${group}<backup><duration>${4 * n}</duration></backup>
        ${note('C3', 4 * n, '<voice>5</voice><staff>2</staff>')}`).replace(
        '<divisions>2</divisions>',
        `<divisions>${2 * n}</divisions>`,
      ),
    )
    for (const s of [read, readMusicXml(writeMusicXml(read))]) {
      const { voices } = s.parts[0]!.measures[0]!
      expect(voices).toHaveLength(2)
      for (const v of voices)
        expect(v.events.reduce((sum, e) => sum + e.ticks, 0)).toBe(2 * TICKS)
    }
  })

  it('writes a clef change on its own staff at its tick', () => {
    const xml = writeMusicXml(
      readMusicXml(
        score(`${note('C5', 4, '<voice>1</voice><staff>1</staff>')}<backup><duration>4</duration></backup>
        ${note('C3', 2, '<voice>5</voice><staff>2</staff>')}
        <attributes><clef number="2"><sign>G</sign><line>2</line></clef></attributes>
        ${note('C4', 2, '<voice>5</voice><staff>2</staff>')}`),
      ),
    )
    const clef = xml.indexOf('<clef number="2">\n          <sign>G')
    expect(clef).toBeGreaterThan(
      xml.indexOf('<step>C</step>\n          <octave>3'),
    )
    expect(clef).toBeLessThan(xml.indexOf('<octave>4</octave>'))
  })
})
