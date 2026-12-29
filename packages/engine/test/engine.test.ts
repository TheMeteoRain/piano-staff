import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import createVerovioModule from 'verovio/wasm'
import { VerovioToolkit } from 'verovio/esm'
import {
  chordMei,
  keySignatureMei,
  movingNoteMei,
  notesMei,
  notesOfStop,
  PAPER_VIEW,
  slotsMei,
  staffChartMei,
  type LoadedScore,
  type PlaybackNote,
} from '@piano-staff/core'
import type { VerovioToolkit as Toolkit } from '../src/toolkit'
import {
  buildPlayback,
  loadScore,
  notesAt,
  readMidi,
  renderPage,
  renderPages,
  renderThumbnail,
  engraver,
  renderSnippet,
  staffWindow,
  notePositions,
  staffLines,
  staffParts,
  scoreKey,
  scoreMeter,
  meterBeat,
  misplaced,
  scoreBeats,
  beatUnits,
  withoutStaves,
  engrave,
} from '../src'
import { renderFirstPage } from '../src/notation'

const FIXTURES = new URL('./fixtures/', import.meta.url)
const LOCAL = new URL('./fixtures/local/', import.meta.url)
const read = (url: URL) => {
  const b = readFileSync(url)
  return b.buffer.slice(
    b.byteOffset,
    b.byteOffset + b.byteLength,
  ) as ArrayBuffer
}
const fixture = (name: string) => read(new URL(name, FIXTURES))

let tk: Toolkit
beforeAll(async () => {
  tk = new VerovioToolkit(await createVerovioModule())
})

const average = (notes: PlaybackNote[]) =>
  notes.reduce((s, n) => s + n.pitch, 0) / notes.length

describe('withoutStaves', () => {
  it('leaves no group that held only the staves left out', () => {
    const piano = `<staffGrp><staffDef n="1"/><staffDef n="2"/></staffGrp>`
    const other = `<staffGrp><grpSym symbol="bracket"/><staffGrp><label>II</label><staffDef n="3"/><staffDef n="4"/></staffGrp></staffGrp>`
    expect(withoutStaves(`<staffGrp>${piano}${other}</staffGrp>`, [3, 4])).toBe(
      `<staffGrp>${piano}</staffGrp>`,
    )
  })
})

describe('staffParts', () => {
  it('finds the piano grand staff after a singer', () => {
    const mei = `<staffGrp><staffDef n="1"/><staffGrp><grpSym symbol="brace"/><staffDef n="2"/><staffDef n="3"/></staffGrp></staffGrp>`
    expect(staffParts(mei)).toEqual(['other', 'rh', 'lh'])
  })

  it('finds a piano whose brace stands on the group around its staves', () => {
    const mei = (staves: string) =>
      `<staffGrp><staffGrp><grpSym symbol="brace"/><staffGrp><instrDef midi.instrnum="0"/>${staves}</staffGrp></staffGrp></staffGrp>`
    const two = '<staffDef n="1"/><staffDef n="2"/>'
    expect(staffParts(mei(two))).toEqual(['rh', 'lh'])
    // three staves: which hand plays the middle one can't be told
    expect(staffParts(mei(`${two}<staffDef n="3"/>`))).toEqual([
      'other',
      'other',
      'other',
    ])
  })

  it('marks every staff other when there is no grand staff', () => {
    expect(
      staffParts('<staffGrp><staffDef n="1"/><staffDef n="2"/></staffGrp>'),
    ).toEqual(['other', 'other'])
  })

  it('takes two keyboard staves, treble over bass, as the two hands', () => {
    const score = (...staves: [clef: string, sound: number][]) =>
      `<staffGrp>${staves.map(([c, i], n) => `<staffDef n="${n + 1}"><instrDef midi.instrnum="${i}"/><clef shape="${c}"/></staffDef>`).join('')}</staffGrp>`
    expect(staffParts(score(['G', 0], ['F', 0]))).toEqual(['rh', 'lh'])
    // a duet, a singer over a bass, a violin over a piano's bass, three parts
    for (const other of [
      score(['G', 0], ['G', 0]),
      score(['G', 52], ['F', 52]),
      score(['G', 40], ['F', 0]),
      score(['G', 0], ['F', 0], ['F', 0]),
    ])
      expect(staffParts(other).every((p) => p === 'other')).toBe(true)
  })
})

describe.each([
  'schumann-op25-18-venetianische-lieder-2.mxl',
  'schumann-op48-04-wenn-ich-in-deine-augen-seh.musicxml',
  'brahms-op19-2-scheiden-und-meiden.mxl',
])('%s', (name) => {
  let score: LoadedScore
  beforeAll(() => {
    score = loadScore(tk, fixture(name))
  })

  it('splits voice, right hand and left hand', () => {
    const rh = score.playback.notes.filter((n) => n.part === 'rh')
    const lh = score.playback.notes.filter((n) => n.part === 'lh')
    expect(rh.length).toBeGreaterThan(0)
    expect(lh.length).toBeGreaterThan(0)
    expect(score.playback.notes.some((n) => n.part === 'other')).toBe(true)
    expect(average(rh)).toBeGreaterThan(average(lh))
  })

  it('stops a held piano note when its key is struck again', () => {
    const byKey = new Map<string, PlaybackNote[]>()
    for (const n of score.playback.notes.filter((n) => n.part !== 'other')) {
      byKey.set(`${n.pitch}`, [...(byKey.get(`${n.pitch}`) ?? []), n])
    }
    for (const notes of byKey.values()) {
      for (let i = 1; i < notes.length; i++) {
        expect(
          notes[i - 1]!.timeMs + notes[i - 1]!.durationMs,
        ).toBeLessThanOrEqual(notes[i]!.timeMs + 0.001)
      }
    }
  })

  it('has bars in playing order inside the duration', () => {
    const starts = score.playback.measures.map((m) => m.startMs)
    expect(starts).toEqual([...starts].sort((a, b) => a - b))
    expect(starts.at(-1)!).toBeLessThan(score.playback.durationMs)
  })

  it('names each bar by its engraved element and written number', () => {
    const first = score.playback.measures[0]!
    expect(first.label).toBe('1')
    const svg = renderPages(tk, 'page', { width: 1000, height: 1400, zoom: 1 })
    expect(svg.join('')).toContain(`id="${first.id}" class="measure"`)
    expect(score.parts.filter((p) => p !== 'other')).toEqual(['rh', 'lh'])
  })

  it('has a beat on every quarter, with downbeats on bar starts', () => {
    const { beats, measures } = score.playback
    expect(beats.length).toBeGreaterThan(measures.length)
    expect(
      beats.every((b, i) => i === 0 || b.timeMs > beats[i - 1]!.timeMs),
    ).toBe(true)
    const barStarts = new Set(measures.map((m) => Math.round(m.startMs)))
    expect(
      beats
        .filter((b) => b.downbeat)
        .every((b) => barStarts.has(Math.round(b.timeMs))),
    ).toBe(true)
  })

  it('engraves pages and continuous layout', () => {
    expect(score.pageCount).toBeGreaterThan(0)
    expect(renderPage(tk, 1, 'page')).toContain('<svg')
    expect(renderPage(tk, 1, 'continuous')).toContain('<svg')
    renderPage(tk, 1, 'page')
  })

  it('finds the notes sounding at the first note', () => {
    expect(
      notesAt(tk, score.playback.notes[0]!.timeMs + 1).length,
    ).toBeGreaterThan(0)
  })
})

describe('metadata', () => {
  it.each([
    ['schumann-op25-18-venetianische-lieder-2.mxl', 'Robert Schumann'],
    [
      'schumann-op48-04-wenn-ich-in-deine-augen-seh.musicxml',
      'Robert Schumann',
    ],
    ['brahms-op19-2-scheiden-und-meiden.mxl', 'Johannes Brahms'],
  ])('reads the title and composer of %s', (name, composer) => {
    const score = loadScore(tk, fixture(name))
    expect(score.title).not.toBe('')
    expect(score.title).not.toMatch(/<|\s{2}/)
    expect(score.composer).toBe(composer)
  })

  it('reads an ampersand in a title and a composer', () => {
    const xml = `<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>Toccata &amp; Fugue</work-title></work><identification><creator type="composer">A &amp; B</creator></identification><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure></part></score-partwise>`
    const score = loadScore(
      tk,
      new TextEncoder().encode(xml).buffer as ArrayBuffer,
    )
    expect([score.title, score.composer]).toEqual(['Toccata & Fugue', 'A & B'])
  })

  it('reads the title MuseScore exported', () => {
    expect(
      loadScore(
        tk,
        fixture('schumann-op48-04-wenn-ich-in-deine-augen-seh.musicxml'),
      ).title,
    ).toContain("Wenn ich in deine Augen seh'")
  })

  it('reads the key and time signature the score starts in', () => {
    const score = loadScore(
      tk,
      fixture('brahms-op19-2-scheiden-und-meiden.mxl'),
    )
    expect(score.key).toBe('F major or D minor')
    expect(score.meter).toBe('3/4')

    const mei = (key: string, meter: string) =>
      `<scoreDef><staffDef n="1">${key}${meter}</staffDef><staffDef n="2"><keySig sig="3f"/></staffDef></scoreDef>`
    expect(
      scoreKey(mei('<keySig xml:id="k" sig="2s" mode="major" />', '')),
    ).toBe('D major')
    expect(scoreKey(mei('<keySig sig="4f" mode="minor"/>', ''))).toBe('F minor')
    expect(scoreKey(mei('<keySig sig="0"/>', ''))).toBe('C major or A minor')
    expect(scoreKey(mei('<keySig sig="mixed"/>', ''))).toBeUndefined()
    expect(scoreKey('<staffDef n="1"/>')).toBeUndefined()
    expect(
      scoreMeter(mei('', '<meterSig count="6" unit="8" sym="common"/>')),
    ).toBe('6/8')
    expect(scoreMeter(mei('', '<meterSig sym="common"/>'))).toBeUndefined()
    expect(scoreMeter('<staffDef n="1"/>')).toBeUndefined()
  })

  it('rejects a file that is not a score', () => {
    expect(() =>
      loadScore(tk, new TextEncoder().encode('not music').buffer),
    ).toThrowErrorMatchingInlineSnapshot(
      `[Error: This file is not a score Verovio can read]`,
    )
  })
})

describe('beat unit', () => {
  // two bars of a dotted half, then bars in the given time signatures
  const xml = (time: string, mark = '', later: string[] = []) =>
    new TextEncoder().encode(`<?xml version="1.0"?>
<score-partwise version="3.1"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
<part id="P1"><measure number="1"><attributes><divisions>2</divisions><key><fifths>0</fifths></key>${time}<clef><sign>G</sign><line>2</line></clef></attributes>${mark}
<note><pitch><step>C</step><octave>4</octave></pitch><duration>6</duration><type>half</type><dot/></note></measure>
<measure number="2"><note><pitch><step>D</step><octave>4</octave></pitch><duration>6</duration><type>half</type><dot/></note></measure>
${later.map((t, i) => `<measure number="${i + 3}"><attributes>${t}</attributes><note><pitch><step>E</step><octave>4</octave></pitch><duration>8</duration><type>whole</type></note></measure>`).join('')}
</part></score-partwise>`).buffer as ArrayBuffer
  const time = (beats: number, type: number) =>
    `<time><beats>${beats}</beats><beat-type>${type}</beat-type></time>`
  const mark = (unit: string, dot: boolean, bpm: number) =>
    `<direction placement="above"><direction-type><metronome><beat-unit>${unit}</beat-unit>${dot ? '<beat-unit-dot/>' : ''}<per-minute>${bpm}</per-minute></metronome></direction-type><sound tempo="${dot ? bpm * 1.5 : bpm}"/></direction>`

  it('counts compound metres in dotted notes and others in their lower note', () => {
    expect(meterBeat(6, 8)).toBe(1.5)
    expect(meterBeat(9, 8)).toBe(1.5)
    expect(meterBeat(12, 8)).toBe(1.5)
    expect(meterBeat(3, 8)).toBe(0.5)
    expect(meterBeat(2, 2)).toBe(2)
    expect(meterBeat(3, 4)).toBe(1)
  })

  it('takes the unit from the tempo mark, then from each new metre', () => {
    const score = loadScore(
      tk,
      xml(time(6, 8), mark('quarter', true, 51), [time(2, 2)]),
    )
    const [, , third] = score.playback.measures
    expect(score.playback.beatUnits).toEqual([
      { timeMs: 0, quarters: 1.5 },
      { timeMs: third!.startMs, quarters: 2 },
    ])
    // ♩. = 51 plays 76.5 quarters a minute
    const [a, b] = score.playback.beats
    expect(60_000 / (b!.timeMs - a!.timeMs)).toBeCloseTo(51, 0)
  })

  it('names a note under an octave line by the key that sounds', () => {
    const up = `<direction><direction-type><octave-shift type="down" size="8"/></direction-type></direction>`
    const file = new TextDecoder()
      .decode(xml(time(3, 4), up))
      .replace('<octave>4<', '<octave>6<')
    const score = loadScore(
      tk,
      new TextEncoder().encode(file).buffer as ArrayBuffer,
    )
    expect(score.playback.notes.map((n) => [n.pitch, n.name])).toEqual([
      [84, 'C6'],
      [62, 'D4'],
    ])
  })

  /** Beats of bars this many quarters long, at one second a quarter. */
  const beatsOf = (count: number, unit: number, ...bars: number[]) => {
    let q = 0
    const at = [...bars, 0].map((length) => (q += length) - length)
    const map = at.map((qstamp, i) => ({
      qstamp,
      tstamp: qstamp * 1000,
      ...(i < bars.length && { measureOn: `m${i}` }),
    }))
    return scoreBeats(map, () => ({ count, unit }))
      .map((b) => `${b.downbeat ? '>' : ''}${b.timeMs / 1000}/${b.parts}`)
      .join(' ')
  }

  it('counts beats from the start of each bar by its time signature', () => {
    expect(beatsOf(3, 4, 3, 3)).toBe('>0/2 1/2 2/2 >3/2 4/2 5/2')
    expect(beatsOf(3, 8, 1.5, 1.5)).toBe('>0/2 0.5/2 1/2 >1.5/2 2/2 2.5/2')
    expect(beatsOf(6, 8, 3, 3)).toBe('>0/3 1.5/3 >3/3 4.5/3')
    // a bar too long keeps its bar line: its last beat is cut short
    expect(beatsOf(4, 4, 4.5, 4)).toBe(
      '>0/2 1/2 2/2 3/2 4/1 >4.5/2 5.5/2 6.5/2 7.5/2',
    )
  })

  it('keeps to the bar lines after an entry out of order', () => {
    const entry = (qstamp: number, tstamp: number, measureOn?: string) => ({
      qstamp,
      tstamp,
      ...(measureOn && { measureOn }),
    })
    const beats = scoreBeats(
      [
        entry(0, 0, 'a'),
        entry(2.01, 1000),
        entry(2, 1000, 'b'),
        entry(4, 3000, 'c'),
        entry(6, 5000),
      ],
      () => ({ count: 2, unit: 4 }),
    )
    expect(beats.filter((b) => b.downbeat).map((b) => b.timeMs)).toEqual([
      0, 1000, 3000,
    ])
  })

  it('counts a pickup back from its bar line, without an accent', () => {
    expect(beatsOf(4, 4, 0.5, 4)).toBe('>0.5/2 1.5/2 2.5/2 3.5/2')
    expect(beatsOf(4, 4, 1.5, 4)).toBe('0.5/2 >1.5/2 2.5/2 3.5/2 4.5/2')
    // the repeat of a piece with a pickup: the bar before it lacks that beat
    expect(beatsOf(3, 4, 1, 3, 2, 1, 3)).toBe(
      '0/2 >1/2 2/2 3/2 >4/2 5/2 6/2 >7/2 8/2 9/2',
    )
  })

  it('finds the times a score can’t have', () => {
    const at = (...times: [q: number, ms: number][]) =>
      misplaced(times.map(([qstamp, tstamp]) => ({ qstamp, tstamp })))
    expect(at([0, 0], [1, 500], [2, 1000])).toBe(0)
    expect(at([-3, 2000], [0, 0], [1, 500])).toBe(2)
  })

  it('takes the unit from the time signature without a tempo mark', () => {
    expect(loadScore(tk, xml(time(6, 8))).playback.beatUnits).toEqual([
      { timeMs: 0, quarters: 1.5 },
    ])
    expect(loadScore(tk, xml(time(2, 2))).playback.beatUnits).toEqual([
      { timeMs: 0, quarters: 2 },
    ])
  })

  it('lets a tempo mark name another unit than the metre', () => {
    const mei = `<scoreDef meter.count="6" meter.unit="8"/><measure xml:id="m1"><tempo mm="120" mm.unit="8"/></measure><measure xml:id="m2"/>`
    expect(
      beatUnits(mei, [
        { index: 1, startMs: 0, id: 'm1', label: '1' },
        { index: 2, startMs: 1000, id: 'm2', label: '2' },
      ]),
    ).toEqual([{ timeMs: 0, quarters: 0.5 }])
  })
})

describe('thumbnails', () => {
  it.each([
    'schumann-op25-18-venetianische-lieder-2.mxl',
    'brahms-op19-2-scheiden-und-meiden.mxl',
  ])('engraves four bars of the piano staves of %s', (name) => {
    const svg = renderThumbnail(tk, fixture(name))
    expect(svg.match(/class="measure"/g)).toHaveLength(4)
    // the grand staff only: two staves a bar, no singer, no lyrics
    expect(svg.match(/class="staff"/g)).toHaveLength(8)
    expect(svg).not.toContain('class="verse"')
    expect(svg).not.toContain('class="label"')
    expect(svg.match(/class="system"/g)).toHaveLength(1)
  })

  it('sets the staves of the notes chart two spaces apart, so its notes climb evenly', () => {
    const svg = renderSnippet(tk, staffChartMei('both', ['C4']))
    const tops = [
      ...svg.matchAll(/class="staff"[^>]*>\s*<path d="M[\d.]+ ([\d.]+)/g),
    ].map((m) => Number(m[1]))
    // the treble staff's four spaces and two more, 180 units each
    expect(tops[1]! - tops[0]!).toBe(6 * 180)
  })

  it('crops a thumbnail to its staves and a staff space around them', () => {
    const svg = staffWindow(
      renderThumbnail(tk, fixture('brahms-op19-2-scheiden-und-meiden.mxl')),
    )
    const [x, y, , h] = svg
      .match(/viewBox="([^"]+)"/)![1]!
      .split(' ')
      .map(Number)
    // the brace left of the staves is inside
    expect(x).toBeLessThan(0)
    const tops = [
      ...svg.matchAll(/class="staff"[^>]*>\s*<path d="M[\d.]+ ([\d.]+)/g),
    ].map((m) => Number(m[1]) / 10)
    // a staff space is 18 units: one above the upper staff, one below the lower
    expect(y).toBeCloseTo(Math.min(...tops) - 18)
    expect(y! + h!).toBeCloseTo(Math.max(...tops) + 5 * 18)
    expect(svg).toContain(`--spaces: ${h! / 18}`)
    // a single staff: its four spaces and one on each side
    expect(staffWindow(renderSnippet(tk, chordMei('C:major')))).toContain(
      '--spaces: 6"',
    )
  })

  it('removes a staff with everything attached to it', () => {
    expect(
      withoutStaves(
        '<staffDef n="1"><label>V</label></staffDef><staffDef n="2"/><staff n="1"><x/></staff><staff n="2"/><dir staff="1">p</dir><slur staff="2"/>',
        [1],
      ),
    ).toBe('<staffDef n="2"/><staff n="2"/><slur staff="2"/>')
  })
})

describe('pages for a view', () => {
  it('fits more bars on a line in a wider view and numbers every bar', () => {
    loadScore(tk, fixture('brahms-op19-2-scheiden-und-meiden.mxl'))
    const barsOnLine = (width: number) => {
      const [page] = renderPages(tk, 'page', { width, height: 2000, zoom: 1 })
      const system = page!.split('class="system"')[1]!
      return system.match(/class="measure"/g)!.length
    }
    expect(barsOnLine(1400)).toBeGreaterThan(barsOnLine(500))
    const [page] = renderPages(tk, 'page', {
      width: 900,
      height: 2000,
      zoom: 1,
    })
    // numbers at the start of each line by default; over every bar on request
    const systems = page!.split('class="system"').length - 1
    expect(page!.match(/class="mNum/g)!.length).toBeLessThanOrEqual(systems)
    const [every] = renderPages(tk, 'page', {
      width: 900,
      height: 2000,
      zoom: 1,
      barNumbers: 'every',
    })
    expect(every!.match(/class="mNum/g)!.length).toBe(
      every!.match(/class="measure"/g)!.length,
    )
    expect(page).toMatch(/class="staff" data-n="2"/)
  })

  it("leaves room on the left for every system's brace", () => {
    loadScore(tk, fixture('brahms-op19-2-scheiden-und-meiden.mxl'))
    const [page] = renderPages(tk, 'page', {
      width: 390,
      height: 2000,
      zoom: 1,
    })
    const margin = Number(
      page!.match(/class="page-margin" transform="translate\(([\d.]+)/)![1],
    )
    const braces = [...page!.matchAll(/class="grpSym">([\s\S]*?)<\/g>/g)]
    expect(braces.length).toBeGreaterThan(1)
    for (const [, paths] of braces) {
      // the brace outline's leftmost point; a staff space is 180 units
      const left = Math.min(
        ...[...paths!.matchAll(/(-?[\d.]+),/g)].map((m) => Number(m[1])),
      )
      expect(margin + left).toBeGreaterThan(1.5 * 180)
    }
  })

  it('draws SMuFL characters in text with the music font', () => {
    // a "pp" typed in a music text font before "con sordina", as MuseScore
    // writes it
    const name = 'schumann-op48-04-wenn-ich-in-deine-augen-seh.musicxml'
    const xml = readFileSync(new URL(name, FIXTURES), 'utf8').replace(
      '<note',
      `<direction placement="below"><direction-type>
        <words font-family="Leland Text">\uE520 \uE520 </words>
        <words font-style="italic">con sordina</words>
      </direction-type><staff>1</staff></direction><note`,
    )
    loadScore(tk, new TextEncoder().encode(xml).buffer)
    const [page] = renderPages(tk, 'page', {
      width: 900,
      height: 2000,
      zoom: 1,
    })
    expect(page).toMatch(/<tspan font-family="Bravura"[^>]*>\uE520 \uE520/)
    expect(page).toContain('@font-face')
    expect(page).toContain('con sordina')
  })

  it('leaves out the instrument name of a single-instrument score', () => {
    const notes = (staff: number) =>
      `<note><pitch><step>C</step><octave>${staff === 1 ? 5 : 3}</octave></pitch><duration>4</duration><type>whole</type><staff>${staff}</staff></note>`
    const bar = (n: number) =>
      `<measure number="${n}">${n === 1 ? '<attributes><divisions>1</divisions><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>' : ''}${notes(1)}<backup><duration>4</duration></backup>${notes(2)}</measure>`
    const xml = `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${[1, 2].map(bar).join('')}</part></score-partwise>`
    const view = { width: 900, height: 2000, zoom: 1 }
    loadScore(tk, new TextEncoder().encode(xml).buffer)
    expect(renderPages(tk, 'page', view)[0]).not.toContain('Piano')

    loadScore(tk, fixture('brahms-op19-2-scheiden-und-meiden.mxl'))
    expect(renderPages(tk, 'page', view)[0]).toContain('Pianoforte')
  })

  it("follows the score's own line breaks where the line fits", () => {
    const bar = (n: number) =>
      `<measure number="${n}">${n === 5 ? '<print new-system="yes"/>' : ''}${n === 1 ? '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' : ''}${'<note><pitch><step>C</step><octave>5</octave></pitch><duration>1</duration><type>quarter</type></note>'.repeat(4)}</measure>`
    const xml = `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Flute</part-name></score-part></part-list><part id="P1">${Array.from({ length: 8 }, (_, i) => bar(i + 1)).join('')}</part></score-partwise>`
    const systems = (width: number) =>
      renderPages(tk, 'page', { width, height: 3000, zoom: 1 })
        .join('')
        .split('class="system"')
        .slice(1)
        .map((system) => (system.match(/class="measure"/g) ?? []).length)
    loadScore(tk, new TextEncoder().encode(xml).buffer)
    // room for all eight bars on one line, but the score breaks after bar 4
    expect(systems(2000)).toEqual([4, 4])
    // too narrow for four bars: lines break before the score's break
    const narrow = systems(400)
    expect(narrow.length).toBeGreaterThan(2)
    expect(narrow.reduce((a, b) => a + b)).toBe(8)
  })

  it('keeps a printed line whole on a full A4 page, however dense', () => {
    // six bars of sixteenths a line: too wide for A4 at the app's scale
    const sixteenths =
      '<note><pitch><step>C</step><octave>5</octave></pitch><duration>1</duration><type>16th</type></note>'.repeat(
        16,
      )
    const bar = (n: number) =>
      `<measure number="${n}">${n === 7 ? '<print new-system="yes"/>' : ''}${n === 1 ? '<attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' : ''}${sixteenths}</measure>`
    const xml = `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Flute</part-name></score-part></part-list><part id="P1">${Array.from({ length: 12 }, (_, i) => bar(i + 1)).join('')}</part></score-partwise>`
    const systems = (view: { width: number; height: number; zoom: number }) =>
      renderPages(tk, 'page', view)
        .join('')
        .split('class="system"')
        .slice(1)
        .map((system) => (system.match(/class="measure"/g) ?? []).length)
    loadScore(tk, new TextEncoder().encode(xml).buffer)
    expect(systems(PAPER_VIEW)).toEqual([6, 6])
    // narrower than A4: the app breaks the lines itself
    expect(systems({ ...PAPER_VIEW, width: 390 }).length).toBeGreaterThan(2)
  })

  it('fits a page printed fuller than a sheet holds onto the sheet', () => {
    const bar = (n: number) =>
      `<measure number="${n}">${n > 1 ? `<print new-${n === 9 ? 'page' : 'system'}="yes"/>` : '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>4</staves></attributes>'}${[1, 2, 3, 4].map((s) => `${s > 1 ? '<backup><duration>4</duration></backup>' : ''}<note><pitch><step>B</step><octave>4</octave></pitch><duration>4</duration><voice>${s}</voice><type>whole</type><staff>${s}</staff></note>`).join('')}</measure>`
    const xml = `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${Array.from({ length: 10 }, (_, i) => bar(i + 1)).join('')}</part></score-partwise>`
    const file = new TextEncoder().encode(xml).buffer
    const height = (page: string) => {
      const [, w, h] = page.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/)!
      return (Number(h) / Number(w)) * PAPER_VIEW.width
    }
    loadScore(tk, file)
    // the same size on screen, where a page may be as tall as its lines
    const { width, height: tall, zoom } = PAPER_VIEW
    const onScreen = () =>
      height(renderPages(tk, 'page', { width, height: tall, zoom })[0]!)
    expect(onScreen()).toBeGreaterThan(PAPER_VIEW.height)
    // twice: the second time the layout is there already
    for (const pages of [1, 2].map(() => renderPages(tk, 'page', PAPER_VIEW))) {
      expect(pages.map((p) => p.match(/class="system"/g)!.length)).toEqual([
        8, 2,
      ])
      for (const page of pages)
        expect(height(page)).toBeLessThanOrEqual(PAPER_VIEW.height)
    }
    expect(onScreen()).toBeGreaterThan(PAPER_VIEW.height)
    expect(height(renderFirstPage(tk, file))).toBeLessThanOrEqual(
      PAPER_VIEW.height,
    )
  })

  it('draws four staves in one part as players, a piano as a piano', () => {
    const score = (clefs: string) =>
      `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>${clefs.length}</staves>${[...clefs].map((c, i) => `<clef number="${i + 1}"><sign>${c}</sign><line>${{ G: 2, C: 3, F: 4 }[c]}</line></clef>`).join('')}</attributes>${[...clefs].map((_, i) => `${i ? '<backup><duration>4</duration></backup>' : ''}<note><rest/><duration>4</duration><voice>${i + 1}</voice><type>whole</type><staff>${i + 1}</staff></note>`).join('')}</measure></part></score-partwise>`
    // a bar line has a path on each staff, and one in each gap it runs through
    const lines = (svg: string) =>
      svg.match(/class="barLine"[^>]*>([\s\S]*?)<\/g>/)![1]!.match(/<path/g)!
        .length
    const drawn = (clefs: string) => {
      loadScore(tk, new TextEncoder().encode(score(clefs)).buffer)
      const shown = lines(renderPages(tk, 'page', PAPER_VIEW)[0]!)
      const edited = lines(
        engrave(tk, score(clefs), PAPER_VIEW, 'full').pages[0]!,
      )
      expect(edited).toBe(shown)
      return shown
    }
    expect(drawn('GGCF')).toBe(4)
    expect(drawn('GFGF')).toBe(7)
    expect(drawn('GF')).toBe(3)
  })

  it('puts the whole score on one page in continuous layout', () => {
    loadScore(tk, fixture('brahms-op19-2-scheiden-und-meiden.mxl'))
    const view = { width: 900, height: 600, zoom: 1 }
    expect(renderPages(tk, 'page', view).length).toBeGreaterThan(1)
    expect(renderPages(tk, 'continuous', view)).toHaveLength(1)
  })
})

describe('engraver', () => {
  it('keeps the loaded score while it draws thumbnails and snippets', async () => {
    const module = await createVerovioModule()
    const e = engraver(new VerovioToolkit(module), new VerovioToolkit(module))
    const view = { width: 900, height: 1200, zoom: 1 }
    const score = e.load(fixture('brahms-op19-2-scheiden-und-meiden.mxl'))
    // the bars and notes on each page, by id (text ids change on every render)
    const engraved = () =>
      e
        .pages('page', view)
        .map((svg) =>
          [...svg.matchAll(/id="([^"]+)" class="(?:measure|note)/g)].map(
            (m) => m[1],
          ),
        )
    const pages = engraved()
    const at = score.playback.notes[3]!.timeMs + 1
    const sounding = e.notesAt(at)

    e.thumbnail(fixture('schumann-op25-18-venetianische-lieder-2.mxl'))
    e.snippet(notesMei('notes-bass', [{ item: 'C3', mark: 'current' }]))

    expect(pages.flat().length).toBeGreaterThan(100)
    expect(engraved()).toEqual(pages)
    expect(e.page(1, 'page')).toContain(score.playback.measures[0]!.id)
    expect(e.notesAt(at)).toEqual(sounding)
  })

  it('prints a score for export beside the loaded one, as Print engraves it', async () => {
    const module = await createVerovioModule()
    const e = engraver(new VerovioToolkit(module), new VerovioToolkit(module))
    const file = fixture(
      'schumann-op48-04-wenn-ich-in-deine-augen-seh.musicxml',
    )
    e.load(file)
    const printPages = e.pages('page', PAPER_VIEW)
    const thumbnail = e.thumbnail(
      fixture('brahms-op19-2-scheiden-und-meiden.mxl'),
    )

    const printed = e.printed(file)
    // the pages Print prints, whatever the sketch toolkit drew before
    const count = (pages: string[]) =>
      pages.map((p) => (p.match(/class="measure"/g) ?? []).length)
    expect(count(printed.pages)).toEqual(count(printPages))
    expect(new TextDecoder().decode(printed.midi.slice(0, 4))).toBe('MThd')
    expect(printed.mei).toMatch(/^<\?xml[\s\S]*<mei\b/)
    // the first page on its own is the printed one, a long score's too
    expect(count([e.firstPage(file)])).toEqual(count(printPages).slice(0, 1))
    const xml = new TextDecoder()
      .decode(file)
      .replace(/(<part [^>]*>)([\s\S]*?)(<\/part>)/g, '$1$2$2$2$3')
    const long = new TextEncoder().encode(xml).buffer as ArrayBuffer
    expect(count([e.firstPage(long)])).toEqual(
      count(e.printed(long).pages).slice(0, 1),
    )
    // it plays as long as it does when it is loaded
    expect(
      Math.abs(e.duration(file) - loadScore(tk, file).playback.durationMs),
    ).toBeLessThan(50)
    // thumbnails keep their own options afterwards
    const geometry = (svg: string) =>
      svg.match(/ (d|viewBox|transform)="[^"]*"/g)
    expect(
      geometry(e.thumbnail(fixture('brahms-op19-2-scheiden-und-meiden.mxl'))),
    ).toEqual(geometry(thumbnail))
  })
})

describe('drill snippets', () => {
  const row = (items: string[]) =>
    renderSnippet(
      tk,
      notesMei(
        'notes-bass',
        items.map((item, i) => ({ item, mark: i === 1 ? 'current' : 'next' })),
      ),
    )

  it('keeps each note’s state as a class and finds where it sits', () => {
    const svg = row(['D3', 'E2', 'C4'])
    expect(svg).toMatch(/id="n1" class="note current"/)
    const at = notePositions(svg)
    expect(Object.keys(at)).toEqual(['n0', 'n1', 'n2'])
    expect(at.n0!.x).toBeLessThan(at.n1!.x)
    expect(at.n1!.x).toBeLessThan(at.n2!.x)
    // E2 hangs below the staff, C4 above it
    expect(at.n1!.y).toBeGreaterThan(at.n0!.y)
    expect(at.n2!.y).toBeLessThan(at.n0!.y)
    expect(at.n2!.x).toBeLessThan(1)
  })

  it('draws the staff at the same size whatever the notes', () => {
    const box = (svg: string) => svg.match(/viewBox="[^"]+"/)![0]
    expect(box(row(['E2', 'E2', 'E2']))).toBe(box(row(['C4', 'C4', 'C4'])))
  })

  it('engraves a moving note at the height of its staff, without staff lines', () => {
    const height = (svg: string) =>
      svg.match(/viewBox="0 0 [\d.]+ ([\d.]+)"/)![1]
    for (const [id, items] of [
      ['notes-bass', ['E2', 'D3', 'C4']],
      ['notes-mixed', ['E2', 'C4', 'A5']],
    ] as const) {
      const staff = renderSnippet(tk, slotsMei(id, 5))
      expect(Object.keys(notePositions(staff))).toHaveLength(5)
      for (const item of items) {
        const note = renderSnippet(tk, movingNoteMei(id, item))
        expect(height(note)).toBe(height(staff))
        expect(note).not.toMatch(/<path d="M0 /)
        // no brace or line joining the grand staff's staves before the note
        expect(note).not.toContain('class="grpSym"')
        expect(note).not.toMatch(/class="system">\s*<path/)
        // the same pitch sits at the same height as on a full row
        const full = renderSnippet(
          tk,
          notesMei(id, [{ item, mark: 'current' }]),
        )
        expect(notePositions(note).n0!.y).toBe(notePositions(full).n0!.y)
      }
    }
  })

  it('finds the staff lines of a snippet', () => {
    // treble: five lines a staff space apart
    const treble = staffLines(renderSnippet(tk, slotsMei('notes-treble', 5)))!
    expect(treble.bottom - treble.top).toBeCloseTo(4 * treble.space)
    // grand staff: from the treble's top line to the bass's bottom line
    const grand = staffLines(renderSnippet(tk, slotsMei('notes-mixed', 5)))!
    expect(grand.bottom - grand.top).toBeGreaterThan(8 * grand.space)
    expect(grand.top).toBeGreaterThan(0)
    expect(grand.bottom).toBeLessThan(1)
  })

  it('engraves key signatures and chords', () => {
    expect(renderSnippet(tk, keySignatureMei('C#'))).toContain('class="keySig"')
    expect(
      renderSnippet(tk, chordMei('A:major')).match(/class="note"/g),
    ).toHaveLength(3)
  })
})

describe('ties', () => {
  it('plays a tied note once', () => {
    // Dichterliebe 4 has no repeats, so each written key press plays once;
    // the second note of a tie continues the first and is not struck again
    const name = 'schumann-op48-04-wenn-ich-in-deine-augen-seh.musicxml'
    const xml = readFileSync(new URL(name, FIXTURES), 'utf8')
    const pitched = (xml.match(/<note\b[\s\S]*?<\/note>/g) ?? []).filter(
      (n) => !n.includes('<rest'),
    )
    const continued = pitched.filter((n) =>
      n.includes('<tie type="stop"'),
    ).length
    expect(continued).toBeGreaterThan(20)

    const played = loadScore(tk, fixture(name)).playback.notes.length
    // same-key notes in two voices merge into one key press, so allow a few
    expect(pitched.length - continued - played).toBeGreaterThanOrEqual(0)
    expect(pitched.length - continued - played).toBeLessThan(10)
  })
})

describe('written note names', () => {
  it('names notes as the score writes them, key signature included', () => {
    // three flats: A♭ and E♭ come from the key signature, G♯ and B♮ are
    // written accidentals
    const note = (step: string, alter: number, octave: number, extra = '') =>
      `<note>${extra}<pitch><step>${step}</step><alter>${alter}</alter><octave>${octave}</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>`
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
<part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>-3</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>
${note('A', -1, 4)}${note('C', 0, 5, '<chord/>')}${note('G', 1, 4)}${note('B', 0, 4)}${note('E', -1, 5)}
<backup><duration>4</duration></backup>
<note><pitch><step>E</step><alter>-1</alter><octave>3</octave></pitch><duration>4</duration><voice>5</voice><type>whole</type><staff>2</staff></note>
</measure></part></score-partwise>`
    const score = loadScore(tk, new TextEncoder().encode(xml).buffer)
    expect(score.playback.notes.map((n) => [n.pitch, n.name])).toEqual([
      [51, 'E♭3'],
      [68, 'A♭4'],
      [72, 'C5'],
      [68, 'G♯4'],
      [71, 'B4'],
      [75, 'E♭5'],
    ])
  })
})

describe('repeats', () => {
  // whole notes C to F, with repeat signs and endings where `bars` says
  const signs = (bars: string[]) => {
    let number = 0
    return new TextEncoder().encode(
      `<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1">${bars
        .map((bar, i) => {
          const ending = bar.match(/\d/)?.[0]
          const left = `${ending ? `<ending number="${ending}" type="start"/>` : ''}${bar.includes('[') ? '<repeat direction="forward"/>' : ''}`
          const right = `${ending ? `<ending number="${ending}" type="stop"/>` : ''}${bar.includes(']') ? '<repeat direction="backward"/>' : ''}`
          number = bar.includes('N') ? 1 : number + 1
          return `<measure number="${number}">${left && `<barline location="left">${left}</barline>`}${i ? '' : '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'}<note><pitch><step>C</step><octave>5</octave></pitch><duration>4</duration><type>whole</type></note>${/[FD]/.test(bar) ? `<direction><direction-type><words>${bar.includes('F') ? 'Fine' : 'D.C.'}</words></direction-type><sound ${bar.includes('F') ? 'fine' : 'dacapo'}="yes"/></direction>` : ''}${right && `<barline location="right">${right}</barline>`}</measure>`
        })
        .join('')}</part></score-partwise>`,
    ).buffer as ArrayBuffer
  }
  it.each([
    ['| ] | ]', '1 2 1 2 3 4 3 4'],
    ['| [ ] | ] |', '1 2 3 2 3 4 5 4 5 6'],
    ['| 1] 2 | ]', '1 2 1 3 4 5 4 5'],
    ['| ] | 1] 2 |', '1 2 1 2 3 4 3 5 6'],
    // endings without a repeat sign belong to the longer repeat around them
    ['[ 1 2 | ]', '1 2 1 3 4 5 1 2 3 4 5'],
    // written out in full, it stays as it is
    ['[ ] [ ]', '1 2 1 2 3 4 3 4'],
    ['| | ]', '1 2 3 1 2 3'],
  ])('%s goes back to where the repeat before it ended', (bars, order) => {
    const { measures } = loadScore(tk, signs(bars.split(' '))).playback
    expect(measures.map((m) => m.label).join(' ')).toBe(order)
  })

  // F: Fine, D: da capo
  it.each([
    ['| F | D | | |', '1 2 3 4 1 2 5 6 7'],
    ['[ F] | D | [ | ]', '1 2 1 2 3 4 1 2 5 6 7 8 6 7 8'],
    ['| F | D | 1] 2 | ]', '1 2 3 4 1 2 5 6 5 7 8 9 8 9'],
    // nothing after the da capo
    ['| F | D', '1 2 3 4 1 2'],
  ])('%s goes on with the music after the Fine', (bars, order) => {
    const { measures } = loadScore(tk, signs(bars.split(' '))).playback
    expect(measures.map((m) => m.label).join(' ')).toBe(order)
  })

  // N: the bar numbers start again
  it.each([
    // each movement has its own da capo and repeats
    ['| | N F | D N | ]', '1 2 3 4 5 6 3 4 7 8 9 7 8 9'],
    ['| | N F D N F | D', '1 2 3 4 5 3 4 6 7 8 9 6 7'],
    // without a Fine the movement is played twice
    ['| | N | D N |', '1 2 3 4 5 3 4 5 6 7'],
    // the next piece keeps its repeats, the da capo has none
    ['[ ] D N 1] 2', '1 2 1 2 3 1 2 3 4 5 4 6'],
    // a trio with bar numbers of its own goes back to the piece before it
    ['| F N | D', '1 2 3 4 5 1 2'],
    ['| | N | D', '1 2 3 4 5 1 2 3 4 5'],
    // nor does a repeat without a start sign leave the movement
    ['| | N F ] D N', '1 2 3 4 5 3 4 5 6 3 4 7'],
  ])('%s keeps a da capo in its movement', (bars, order) => {
    const file = signs(bars.split(' '))
    const { measures } = loadScore(tk, file).playback
    const written = [
      ...tk.getMEI().matchAll(/<measure\b[^>]*xml:id="([^"]+)"/g),
    ]
    const ids = written.map(([, id]) => id)
    expect(measures.map((m) => ids.indexOf(m.id) + 1).join(' ')).toBe(order)
  })

  it('plays repeated bars again', () => {
    const score = loadScore(
      tk,
      fixture('brahms-op19-2-scheiden-und-meiden.mxl'),
    )
    const writtenBars = (tk.getMEI().match(/<measure\b/g) ?? []).length
    expect(score.playback.measures.length).toBeGreaterThan(writtenBars)
    // a repeated bar points at the bar engraved on the page, with its number
    const engraved = renderPages(tk, 'page', {
      width: 1000,
      height: 1400,
      zoom: 1,
    }).join('')
    for (const bar of score.playback.measures) {
      expect(engraved).toContain(`id="${bar.id}" class="measure"`)
      expect(engraved).toMatch(
        new RegExp(`id="${bar.id}" class="measure" data-n="${bar.label}"`),
      )
    }
  })
})

describe('rolled chords', () => {
  const chord = (roll: boolean) =>
    ['C4', 'E4', 'G4', 'C5']
      .map(
        (key, i) =>
          `<note>${i ? '<chord/>' : ''}<pitch><step>${key[0]}</step><octave>${key[1]}</octave></pitch><duration>2</duration><type>half</type>${roll ? '<notations><arpeggiate/></notations>' : ''}</note>`,
      )
      .join('')
  const xml = `<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>${chord(true)}${chord(false)}<barline location="right"><repeat direction="backward"/></barline></measure></part></score-partwise>`

  it('know when they begin, each time they are played', () => {
    const { playback, onsets } = loadScore(
      tk,
      new TextEncoder().encode(xml).buffer as ArrayBuffer,
    )
    expect(playback.notes.map((n) => n.chordMs)).toEqual(
      [0, undefined, 2000, undefined].flatMap((at) => [at, at, at, at]),
    )
    expect(playback.notes[1]!.timeMs).toBeGreaterThan(20)
    expect(notesOfStop(onsets, 0)).toHaveLength(4)
    expect(notesOfStop(onsets, 1000)).toHaveLength(4)
  })
})

describe('element ids', () => {
  // the score editor addresses what it wrote by the ids it wrote
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">
<measure number="1" id="bar-1"><attributes><divisions>2</divisions><time><beats>2</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>
<direction id="dir-1" placement="below"><direction-type><dynamics id="dyn-1"><p/></dynamics></direction-type><staff>1</staff></direction>
<note id="grace-1"><grace/><pitch><step>D</step><octave>5</octave></pitch><voice>1</voice><type>eighth</type><staff>1</staff></note>
<note id="note-1"><pitch><step>C</step><octave>5</octave></pitch><duration>2</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
<note id="chord-1a"><pitch><step>E</step><octave>4</octave></pitch><duration>2</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
<note id="chord-1b"><chord/><pitch><step>G</step><octave>4</octave></pitch><duration>2</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
<backup><duration>4</duration></backup>
<note id="rest-2"><rest/><duration>2</duration><voice>2</voice><type>quarter</type><staff>1</staff></note>
<note id="note-2"><pitch><step>A</step><octave>3</octave></pitch><duration>2</duration><voice>2</voice><type>quarter</type><staff>1</staff></note>
<backup><duration>4</duration></backup>
<note id="hidden-5" print-object="no"><rest/><duration>2</duration><voice>5</voice><type>quarter</type><staff>2</staff></note>
<note id="note-5"><pitch><step>C</step><octave>3</octave></pitch><duration>2</duration><voice>5</voice><type>quarter</type><staff>2</staff></note>
</measure>
<measure number="2" id="bar-2"><note id="whole-1"><rest measure="yes"/><duration>4</duration><voice>1</voice><staff>1</staff></note><backup><duration>4</duration></backup><note id="whole-5"><rest measure="yes"/><duration>4</duration><voice>5</voice><staff>2</staff></note></measure>
</part></score-partwise>`

  it('keeps MusicXML ids as MEI and SVG element ids, in written order', () => {
    loadScore(tk, new TextEncoder().encode(xml).buffer as ArrayBuffer)
    const mei = tk.getMEI()
    const written = [
      ...mei.matchAll(
        /<(measure|note|rest|mRest|space)\b[^>]*xml:id="([^"]+)"/g,
      ),
    ].map((m) => `${m[1]}:${m[2]}`)
    // a direction gets an id of Verovio's own: the editor finds it by its
    // bar, staff and beat
    expect(mei).toMatch(/<dynam\b[^>]*xml:id="(?!dir-1|dyn-1)[^"]+"/)
    expect(written).toEqual([
      'measure:bar-1',
      'note:grace-1',
      'note:note-1',
      'note:chord-1a',
      'note:chord-1b',
      'rest:rest-2',
      'note:note-2',
      'space:hidden-5',
      'note:note-5',
      'measure:bar-2',
      'mRest:whole-1',
      'mRest:whole-5',
    ])
    const svg = renderPages(tk, 'page', PAPER_VIEW)[0]!
    for (const id of written.map((w) => w.split(':')[1]))
      expect(svg).toContain(`id="${id}"`)
  })

  it('keeps them when a staff is marked not printed on a line', () => {
    const hidden = xml.replace(
      '</attributes>',
      '</attributes><attributes><staff-details number="2" print-object="no"/></attributes>',
    )
    const score = loadScore(
      tk,
      new TextEncoder().encode(hidden).buffer as ArrayBuffer,
    )
    expect(score.playback.measures.map((m) => m.id)).toEqual(['bar-1', 'bar-2'])
    expect(score.onsets.flatMap((o) => o.notes)).toContain('note-1')
    const svg = renderPages(tk, 'page', PAPER_VIEW)[0]!
    for (const id of ['bar-1', 'note-1', 'chord-1b', 'note-5', 'bar-2'])
      expect(svg).toContain(`id="${id}"`)
    const { pages, bars } = engrave(tk, hidden, PAPER_VIEW, 'full')
    expect(Object.keys(bars)).toEqual(['bar-1', 'bar-2'])
    expect(pages[0]).toContain('id="note-1"')
  })

  it('writes the voice of each layer into the SVG when asked', () => {
    tk.setOptions({ svgAdditionalAttribute: ['layer@n', 'note@pname'] })
    tk.loadData(xml)
    const svg = tk.renderToSVG(1)
    expect(svg).toMatch(/class="layer" data-n="2"/)
    expect(svg).toMatch(/id="note-1" class="note" data-pname="c"/)
  })
})

describe('sustain pedal', () => {
  it('holds piano notes longer than written, and never the voice', () => {
    const name = 'schumann-op25-18-venetianische-lieder-2.mxl'
    const withPedal = loadScore(tk, fixture(name)).playback.notes
    const midi = readMidi(
      Uint8Array.from(atob(tk.renderToMIDI()), (c) => c.charCodeAt(0)),
    )
    expect(midi.tracks.some((t) => t.pedal.length > 0)).toBe(true)
    for (const t of midi.tracks) t.pedal = []
    const noPedal = buildPlayback(
      midi,
      ['other', ...staffParts(tk.getMEI())],
      [],
    ).notes

    const length = (notes: PlaybackNote[], piano: boolean) =>
      notes
        .filter((n) => (n.part !== 'other') === piano)
        .reduce((s, n) => s + n.durationMs, 0)
    expect(length(withPedal, true)).toBeGreaterThan(length(noPedal, true))
    expect(length(withPedal, false)).toBe(length(noPedal, false))
    // how long each key is held stays the written length
    expect(withPedal.map((n) => n.keyMs)).toEqual(noPedal.map((n) => n.keyMs))
    expect(withPedal.every((n) => n.keyMs <= n.durationMs)).toBe(true)
  })
})

const local = existsSync(LOCAL)
  ? readdirSync(LOCAL).filter((f) => /\.(mxl|musicxml|xml)$/.test(f))
  : []
describe.runIf(local.length > 0).each(local)('local score %s', (name) => {
  it('loads with both hands', () => {
    const score = loadScore(tk, read(new URL(name, LOCAL)))
    expect(score.playback.notes.some((n) => n.part === 'rh')).toBe(true)
    expect(score.playback.notes.some((n) => n.part === 'lh')).toBe(true)
  })
})
