import { describe, expect, it } from 'vitest'
import { findable, newPiece, pieceFacts, pieceTags, scoreFacts, scoreLevel } from '../src'

const note = (step: string, octave: number, duration: number, more = '') =>
  `<note>${more}<pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${duration}</duration><staff>1</staff></note>`
const part = (id: string, measure: string, bars: number, attributes = '') =>
  `<part id="${id}">${Array.from({ length: bars }, (_, i) =>
    `<measure number="${i + 1}">${i ? '' : `<attributes><divisions>4</divisions>${attributes}</attributes><sound tempo="120"/>`}${measure}</measure>`,
  ).join('')}</part>`
const score = (...parts: string[]) => `<score-partwise>${parts.join('')}</score-partwise>`

// one slow hand; and both in fast octaves, on two staves of one part
const easy = 'CDEF'.split('').map((s) => note(s, 4, 4)).join('')
const octaves = 'CGCGCGCGCGCGCGCG'.split('').map((s, i) => note(s, 4 + (i % 3), 1) + note(s, 5 + (i % 3), 1, '<chord/>')).join('')
const hard = `${octaves}<backup><duration>16</duration></backup>${octaves.replaceAll('<staff>1', '<staff>2')}`

describe('scoreLevel', () => {
  it('is low for a slow single line, high for fast octaves in both hands', () => {
    expect(scoreLevel(score(part('P1', easy, 8)))).toBe(0)
    expect(scoreLevel(score(part('P1', hard, 32, '<staves>2</staves>')))).toBe(4)
  })
  it('follows the tempo', () => {
    const xml = score(part('P1', hard, 32, '<staves>2</staves>'))
    expect(scoreLevel(xml.replace('tempo="120"', 'tempo="30"'))).toBeLessThan(4)
  })
  it('goes by the piano, not the part it accompanies', () => {
    const piano = part('P2', `${easy}<backup><duration>16</duration></backup>${easy.replaceAll('<staff>1', '<staff>2')}`, 32, '<staves>2</staves>')
    expect(scoreLevel(score(part('P1', octaves, 32), piano))).toBe(scoreLevel(score(piano)))
  })
  it('reads a piano written as two parts joined by a brace as two hands', () => {
    const list = '<part-list><part-group number="1" type="start"><group-symbol>brace</group-symbol></part-group><score-part id="P1"/><score-part id="P2"/><part-group number="1" type="stop"/></part-list>'
    const two = score(list, part('P1', octaves, 32), part('P2', octaves, 32))
    expect(scoreLevel(two)).toBe(scoreLevel(score(part('P1', hard, 32, '<staves>2</staves>'))))
  })
  it('reads two keyboard parts, treble over bass, as two hands', () => {
    const list = '<part-list><score-part id="P1"><midi-program>1</midi-program></score-part><score-part id="P2"><midi-program>1</midi-program></score-part></part-list>'
    const clef = (sign: string) => `<clef><sign>${sign}</sign></clef>`
    const two = score(list, part('P1', octaves, 32, clef('G')), part('P2', octaves, 32, clef('F')))
    expect(scoreLevel(two)).toBe(scoreLevel(score(part('P1', hard, 32, '<staves>2</staves>'))))
  })
  it('is not told for a few measures, or no notes', () => {
    expect(scoreLevel(score(part('P1', easy, 3)))).toBeUndefined()
    expect(scoreLevel(score(part('P1', '', 32)))).toBeUndefined()
    expect(scoreLevel('')).toBeUndefined()
  })
  it('is the first tag of a piece', () => {
    const own = newPiece({ title: 'A', composer: '', scoreHash: 'x', bars: '8', source: 'file' })
    expect(pieceTags(own)).toEqual(['Private'])
    expect(pieceTags({ ...own, facts: { keys: [], level: 1 } })).toEqual(['Easy', 'Private'])
  })
  it('is found by and listed for a score of the learner’s own; one from Shared keeps its own', () => {
    const facts = scoreFacts(score(part('P1', easy, 8)))
    const own = { ...newPiece({ title: 'A', composer: '', scoreHash: 'x', bars: '8', source: 'file' }), facts }
    expect(findable(own).versions[0]!.level).toBe(0)
    expect(pieceFacts(own).find((f) => f.term === 'Level')!.value).toBe('Beginner')
    const shared = { ...own, source: { shared: 'k:1', level: 3, style: 'Folk', updated: 1 } }
    expect(findable(shared as never).versions[0]!.level).toBe(3)
  })
})
