import { describe, expect, it } from 'vitest'
import {
  CHEAT_SHEETS,
  CIRCLE,
  KEY_SIGNATURES,
  cheatSheet,
  circleAccidentals,
  circleSecondName,
} from '../src'

const byMajor = (name: string) => KEY_SIGNATURES.find((k) => k.major === name)!

describe('key signatures', () => {
  it('has the 15 keys: C, the sharp keys 1–7, the flat keys 1–7', () => {
    expect(KEY_SIGNATURES.map((k) => [k.major, k.key.accidentals])).toEqual([
      ['C major', 0],
      ['G major', 1],
      ['D major', 2],
      ['A major', 3],
      ['E major', 4],
      ['B major', 5],
      ['F♯ major', 6],
      ['C♯ major', 7],
      ['F major', -1],
      ['B♭ major', -2],
      ['E♭ major', -3],
      ['A♭ major', -4],
      ['D♭ major', -5],
      ['G♭ major', -6],
      ['C♭ major', -7],
    ])
  })

  it('pairs each major key with its relative minor', () => {
    expect(KEY_SIGNATURES.map((k) => k.minor)).toEqual([
      'A minor',
      'E minor',
      'B minor',
      'F♯ minor',
      'C♯ minor',
      'G♯ minor',
      'D♯ minor',
      'A♯ minor',
      'D minor',
      'G minor',
      'C minor',
      'F minor',
      'B♭ minor',
      'E♭ minor',
      'A♭ minor',
    ])
  })

  it('writes the accidentals in their order', () => {
    expect(byMajor('C major').accidentals).toBe('No sharps or flats')
    expect(byMajor('G major').accidentals).toBe('1 sharp · F♯')
    expect(byMajor('C♯ major').accidentals).toBe(
      '7 sharps · F♯ C♯ G♯ D♯ A♯ E♯ B♯',
    )
    expect(byMajor('C♭ major').accidentals).toBe(
      '7 flats · B♭ E♭ A♭ D♭ G♭ C♭ F♭',
    )
  })

  it('names the three pairs of keys that sound the same', () => {
    const same = KEY_SIGNATURES.filter((k) => k.soundsTheSameAs).map((k) => [
      k.major,
      k.soundsTheSameAs,
    ])
    expect(same).toEqual([
      ['B major', 'C♭ major'],
      ['F♯ major', 'G♭ major'],
      ['C♯ major', 'D♭ major'],
      ['D♭ major', 'C♯ major'],
      ['G♭ major', 'F♯ major'],
      ['C♭ major', 'B major'],
    ])
  })

  it('plays the tonic chords of the major key and its relative minor', () => {
    // D F♯ A, then B D F♯
    expect(byMajor('D major').chords).toEqual([
      [62, 66, 69],
      [71, 74, 78],
    ])
    // C♭ E♭ G♭ is B D♯ F♯; A♭ C♭ E♭
    expect(byMajor('C♭ major').chords).toEqual([
      [59, 63, 66],
      [68, 71, 75],
    ])
  })

  it('reads a key for screen readers', () => {
    expect(byMajor('D major').spoken).toBe(
      'D major, B minor, 2 sharps: F sharp, C sharp. Press to hear the chords.',
    )
    expect(byMajor('C major').spoken).toBe(
      'C major, A minor, no sharps or flats. Press to hear the chords.',
    )
  })
})

describe('circle of fifths', () => {
  it('goes clockwise from C, majors outside and their relative minors inside', () => {
    expect(CIRCLE.major.map((k) => k.label)).toEqual(
      'C G D A E B F♯ D♭ A♭ E♭ B♭ F'.split(' '),
    )
    expect(CIRCLE.minor.map((k) => k.label)).toEqual(
      'Am Em Bm F♯m C♯m G♯m D♯m B♭m Fm Cm Gm Dm'.split(' '),
    )
    // each step clockwise adds a sharp or takes away a flat
    expect(CIRCLE.major.map((k) => k.key.accidentals)).toEqual([
      0, 1, 2, 3, 4, 5, 6, -5, -4, -3, -2, -1,
    ])
    expect(CIRCLE.major.map((k) => circleAccidentals(k.key))).toEqual(
      ', 1♯, 2♯, 3♯, 4♯, 5♯, 6♯, 5♭, 4♭, 3♭, 2♭, 1♭'.split(', '),
    )
    expect(CIRCLE.major.map((k) => circleSecondName(k.key))).toEqual([
      ...Array(5).fill(undefined),
      'C♭',
      'G♭',
      'C♯',
      ...Array(4).fill(undefined),
    ])
  })

  it('names the relative key', () => {
    expect(CIRCLE.major[1]!.relative).toBe('Relative minor: E minor')
    expect(CIRCLE.minor[7]!.relative).toBe('Relative major: D♭ major')
    expect(CIRCLE.minor[6]!.name).toBe('D♯ minor')
  })

  it('spells the triads by letter', () => {
    expect(CIRCLE.major[1]!.notes).toEqual(['G', 'B', 'D'])
    expect(CIRCLE.major[7]!.notes).toEqual(['D♭', 'F', 'A♭'])
    expect(CIRCLE.minor[6]!.notes).toEqual(['D♯', 'F♯', 'A♯'])
    expect(CIRCLE.minor[7]!.notes).toEqual(['B♭', 'D♭', 'F'])
  })

  it('voices each triad with its root between F3 and E4', () => {
    for (const k of [...CIRCLE.major, ...CIRCLE.minor]) {
      expect(k.pitches[0]).toBeGreaterThanOrEqual(53)
      expect(k.pitches[0]).toBeLessThanOrEqual(64)
    }
    // C E G from middle C; F♯ A♯ C♯ from F♯3
    expect(CIRCLE.major[0]!.pitches).toEqual([60, 64, 67])
    expect(CIRCLE.major[6]!.pianoKeys).toEqual(['F#3', 'A#3', 'C#4'])
    expect(CIRCLE.minor[4]!.pianoKeys).toEqual(['C#4', 'E4', 'G#4'])
  })

  it('reads a slice for screen readers', () => {
    expect(CIRCLE.major[1]!.spoken).toBe(
      'G major, 1 sharp, relative minor E minor: G, B, D',
    )
    expect(CIRCLE.minor[0]!.spoken).toBe(
      'A minor, no sharps or flats, relative major C major: A, C, E',
    )
  })
})

describe('cheat sheets', () => {
  it('finds a sheet by its address', () => {
    expect(cheatSheet('key-signatures')?.name).toBe('Key signatures')
    expect(cheatSheet('circle-of-fifths')?.name).toBe('Circle of fifths')
    expect(cheatSheet('nope')).toBeUndefined()
    expect(CHEAT_SHEETS[0]!.tile).toContain('keysig="3s"')
  })
})
