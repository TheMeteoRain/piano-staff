import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import createVerovioModule from 'verovio/wasm'
import { VerovioToolkit } from 'verovio/esm'
import { PAPER_VIEW } from '@piano-staff/core'
import {
  lineScore,
  withBreaks,
  readMusicXml,
  writeMusicXml,
  type EditScore,
} from '@piano-staff/core/score-edit'
import type { VerovioToolkit as Toolkit } from '../src/toolkit'
import { barPlaces, engrave, spliceLine, type Engraving } from '../src'
import { mxlText } from './unzip'

let tk: Toolkit
beforeAll(async () => {
  tk = new VerovioToolkit(await createVerovioModule())
})

const fixture = (name: string) => {
  const b = readFileSync(new URL(`./fixtures/${name}`, import.meta.url))
  return mxlText(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer,
  )
}

// notehead positions by note id, in Verovio's units (180 a staff space)
function heads(svg: string) {
  const out = new Map<string, [number, number]>()
  for (const m of svg.matchAll(
    /<g id="([^"]+)" class="note[ "][\s\S]*?class="notehead">\s*<use [^>]*transform="translate\(([\d.-]+), ([\d.-]+)\)/g,
  ))
    out.set(m[1]!, [Number(m[2]), Number(m[3])])
  return out
}

// how far the line's noteheads are from the same notes on the page, each
// measured from the line's first note
function offset(page: string, line: string) {
  const a = heads(page)
  const b = heads(line)
  const ids = [...b.keys()].filter((id) => a.has(id))
  const [ax, ay] = a.get(ids[0]!)!
  const [bx, by] = b.get(ids[0]!)!
  return {
    matched: ids.length / b.size,
    dx: Math.max(
      ...ids.map((id) => Math.abs(a.get(id)![0] - ax - (b.get(id)![0] - bx))),
    ),
    dy: Math.max(
      ...ids.map((id) => Math.abs(a.get(id)![1] - ay - (b.get(id)![1] - by))),
    ),
  }
}

// the measures on a line of a full engraving, as indices into the model
function lineMeasures(score: EditScore, full: Engraving, line: number) {
  const ids = score.parts[0]!.measures.map((m) => m.id)
  const on = ids.flatMap((id, i) => (full.bars[id]?.line === line ? [i] : []))
  return [on[0]!, on.at(-1)!] as const
}

const system = (svg: string, firstBar: string) =>
  svg
    .split('class="system"')
    .find((s) => s.includes(`<g id="${firstBar}" class="measure"`))!

describe('engrave', () => {
  const score = readMusicXml(fixture('brahms-op19-2-scheiden-und-meiden.mxl'))
  const xml = writeMusicXml(score)
  let full: Engraving
  beforeAll(() => {
    full = engrave(tk, xml, PAPER_VIEW, 'full')
  })

  it('engraves every bar and says which line and page it is on', () => {
    const ids = score.parts[0]!.measures.map((m) => m.id)
    expect(full.pages.length).toBeGreaterThan(0)
    const places = ids.map((id) => full.bars[id]!)
    expect(places.every(Boolean)).toBe(true)
    // lines and pages run on in written order
    places.slice(1).forEach((p, i) => {
      expect(p.line).toBeGreaterThanOrEqual(places[i]!.line)
      expect(p.page).toBeGreaterThanOrEqual(places[i]!.page)
    })
    expect(places.at(-1)!.line).toBeGreaterThan(2)
    // a single score has no part name; this one has two parts
    expect(full.pages[0]).toContain('class="label"')
  })

  it('engraves one line alone where the full engraving puts its notes', () => {
    const [from, to] = lineMeasures(score, full, 2)
    const ids = score.parts[0]!.measures.slice(from, to + 1).map((m) => m.id)
    const alone = engrave(
      tk,
      writeMusicXml(lineScore(score, from, to)),
      PAPER_VIEW,
      'line',
    )
    expect(alone.pages).toHaveLength(1)
    expect(Object.keys(alone.bars)).toEqual(ids)
    expect(new Set(Object.values(alone.bars).map((b) => b.line))).toEqual(
      new Set([0]),
    )
    const page = full.pages[full.bars[ids[0]!]!.page - 1]!
    const { matched, dx, dy } = offset(system(page, ids[0]!), alone.pages[0]!)
    expect(matched).toBe(1)
    // within 0.16 staff space of the smart layout (phase 0: 28 units)
    expect(dx).toBeLessThanOrEqual(30)
    expect(dy).toBeLessThanOrEqual(1)
    // the time signature in force is there but not drawn; the key is
    expect(alone.pages[0]).toMatch(/class="meterSig" visibility="hidden"/)
    expect(alone.pages[0]).toContain('class="clef"')
  })
})

describe('editing: kept breaks, changed pages and the line spliced in', () => {
  const xml = (bars: number) =>
    writeMusicXml(
      readMusicXml(
        `<score-partwise><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${Array.from(
          { length: bars },
          (_, i) =>
            `<measure number="${i + 1}">${i === 0 ? '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' : ''}${['C', 'D', 'E', 'F'].map((s) => `<note><pitch><step>${s}</step><octave>5</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type></note>`).join('')}</measure>`,
        ).join('')}</part></score-partwise>`,
      ),
    )
  const score = readMusicXml(xml(160))

  it('renders only the pages with an edited bar when the breaks are kept', () => {
    const full = engrave(tk, writeMusicXml(score), PAPER_VIEW, 'full')
    expect(full.pages.length).toBeGreaterThan(1)
    const kept = withBreaks(score, full.bars)
    // a bar on page 2 edited: its notes become one whole note
    const id = Object.entries(full.bars).find(([, p]) => p.page === 2)![0]
    const edited = writeMusicXml(kept).replace(
      new RegExp(`(<measure id="${id}"[\\s\\S]*?)<type>quarter</type>`),
      '$1<type>eighth</type>',
    )
    const again = engrave(tk, edited, PAPER_VIEW, 'full', {
      bars: full.bars,
      dirty: [id],
    })
    expect(again.pages.map((p) => p !== null)).toEqual(
      full.pages.map((_, i) => i === 1),
    )
    expect(again.bars).toEqual(full.bars)
  })

  it('splices a line engraved alone into its page', () => {
    const full = engrave(tk, writeMusicXml(score), PAPER_VIEW, 'full')
    const ids = score.parts[0]!.measures.map((m) => m.id)
    const on = ids.flatMap((id, i) => (full.bars[id]!.line === 1 ? [i] : []))
    const alone = engrave(
      tk,
      writeMusicXml(lineScore(score, on[0]!, on.at(-1)!)),
      PAPER_VIEW,
      'line',
    )
    const page = full.pages[0]!
    const spliced = spliceLine(page, alone.pages[0]!)
    expect(spliced).not.toBe(page)
    expect(spliced.split('class="system"')).toHaveLength(
      page.split('class="system"').length,
    )
    expect(Object.keys(barPlaces([spliced]))).toEqual(
      Object.keys(barPlaces([page])),
    )
    // the line's glyphs are named as the page's
    const lineId = alone.pages[0]!.match(/<svg\b[^>]*\bid="([^"]+)"/)![1]
    expect(spliced).not.toContain(`-${lineId}"`)
    // a line the page doesn't hold leaves it as it was
    expect(spliceLine(full.pages[1]!, alone.pages[0]!)).toBe(full.pages[1])
  })
})

describe('engrave a line with changes inside it', () => {
  const bar = (n: number, body: string) =>
    `<measure number="${n}">${body}</measure>`
  const notes = (staff: number, octave: number, voice: number) =>
    ['C', 'D', 'E', 'F']
      .map(
        (s) =>
          `<note><pitch><step>${s}</step><octave>${octave}</octave></pitch><duration>1</duration><voice>${voice}</voice><type>quarter</type><staff>${staff}</staff></note>`,
      )
      .join('')
  const both = (extra = '', mid = '') =>
    `${extra}${notes(1, 5, 1)}<backup><duration>4</duration></backup>${notes(
      2,
      3,
      5,
    ).replace('</note><note>', `</note>${mid}<note>`)}`
  const xml = `<score-partwise><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">
    ${bar(1, `<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>${both()}`)}
    ${bar(2, both('', '<attributes><clef number="2"><sign>G</sign><line>2</line></clef></attributes>'))}
    ${bar(3, both('<attributes><key><fifths>2</fifths></key></attributes>'))}
    ${bar(4, both())}
  </part></score-partwise>`
  const score = readMusicXml(xml)
  const wide = { ...PAPER_VIEW, width: 2000 }

  it('shows a clef change inside a bar and a key change on the line', () => {
    const full = engrave(tk, writeMusicXml(score), wide, 'full')
    expect(new Set(Object.values(full.bars).map((b) => b.line)).size).toBe(1)
    // the line from bar 2 starts with the clefs and key in force at bar 2
    const alone = engrave(
      tk,
      writeMusicXml(lineScore(score, 1, 3)),
      wide,
      'line',
    )
    const svg = alone.pages[0]!
    expect(Object.keys(alone.bars)).toEqual(['m2', 'm3', 'm4'])
    // two clefs at the start, one inside bar 2
    expect(svg.match(/class="clef"/g)).toHaveLength(3)
    expect(svg.match(/class="keySig"/g)?.length).toBeGreaterThanOrEqual(2)
    // part name hidden for a single part
    expect(svg).not.toContain('class="label"')
    // the lower staff of bar 2 changes to the treble clef after its first
    // note: the D3 after it sits lower than the C3 before it
    const h = heads(svg)
    expect(h.get('m2n6')![1]).toBeGreaterThan(h.get('m2n5')![1])
  })
})
