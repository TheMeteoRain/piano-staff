import { beforeAll, describe, expect, it } from 'vitest'
import createVerovioModule from 'verovio/wasm'
import { VerovioToolkit } from 'verovio/esm'
import { PAPER_VIEW } from '@piano-staff/core'
import {
  TICKS,
  SYMBOLS,
  addNote,
  lineScore,
  newScoreXml,
  readMusicXml,
  startCaret,
  writeMusicXml,
  type EditScore,
} from '@piano-staff/core/score-edit'
import type { VerovioToolkit as Toolkit } from '../src/toolkit'
import { engrave, markAdded } from '../src'

let tk: Toolkit
beforeAll(async () => {
  tk = new VerovioToolkit(await createVerovioModule())
})

// two measures of quarter notes on the upper staff of a grand staff
function tune() {
  let s = readMusicXml(
    newScoreXml({
      title: 'T',
      composer: '',
      fifths: 0,
      mode: 'major',
      beats: 4,
      beatType: 4,
      tempo: 100,
      staves: 2,
      pickup: false,
    }),
  )
  let c = startCaret()
  for (const step of ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C'] as const) {
    const r = addNote(s, c, [{ step, octave: 5 }], { type: 'quarter', dots: 0 })
    s = r.score
    c = { ...r.caret, selected: undefined }
  }
  return s
}
const line = (s: EditScore) =>
  engrave(tk, writeMusicXml(lineScore(s, 0, 1)), PAPER_VIEW, 'line').pages[0]!
const marked = (svg: string) =>
  [...svg.matchAll(/class="([^" ]+) previewed"/g)].map((m) => m[1])

describe('mark what a symbol adds to a line', () => {
  it('marks only the marks the symbol adds', () => {
    const before = tune()
    const target = {
      caret: { ...startCaret(), tick: TICKS, selected: { measure: 0, tick: TICKS } },
    }
    const plain = line(before)
    expect(marked(markAdded(plain, line(before), 'previewed'))).toEqual([])
    const cases: [string, string[]][] = [
      ['articulation-staccato', ['artic']],
      ['dynamic-mf', ['dynam']],
      ['hairpin-crescendo', ['hairpin']],
      ['chord-Am', ['harm']],
      ['text-dolce', ['dir']],
      ['ornament-trill-mark', ['trill']],
      ['fingering-3', ['fing']],
    ]
    for (const [id, classes] of cases) {
      const symbol = SYMBOLS.find((s) => s.id === id)!
      const after = line(symbol.apply!(before, target).score)
      expect(marked(markAdded(plain, after, 'previewed')), id).toEqual(classes)
    }
  })
})
