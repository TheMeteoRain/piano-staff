import { describe, expect, it } from 'vitest'
import {
  TICKS,
  capacity,
  readMusicXml,
  restEvents,
  restSpans,
  spansOf,
  splitAtBarline,
  timesOf,
  trimTrailingRests,
  type Event,
  type Time,
} from '../src/score-edit'

const time = (beats: number, beatType: number): Time => ({
  beats: String(beats),
  beatType: String(beatType),
  attrs: {},
})
const Q = TICKS
const E = TICKS / 2
const names = (spans: { length: { type?: string; dots: number } }[]) =>
  spans.map((s) => `${s.length.type ?? 'bar'}${'.'.repeat(s.length.dots)}`)

describe('restSpans', () => {
  it('fills a whole empty bar with a bar rest', () => {
    expect(names(restSpans(time(4, 4), 0, 4 * Q))).toEqual(['bar'])
    expect(names(restSpans(time(6, 8), 0, 6 * E))).toEqual(['bar'])
  })

  it('groups rests by the beats of simple metres', () => {
    expect(names(restSpans(time(4, 4), Q, 4 * Q))).toEqual(['quarter', 'half'])
    expect(names(restSpans(time(4, 4), E, 4 * Q))).toEqual([
      'eighth',
      'quarter',
      'half',
    ])
    expect(names(restSpans(time(4, 4), 0, 3 * Q))).toEqual(['half', 'quarter'])
    expect(names(restSpans(time(3, 4), Q, 3 * Q))).toEqual([
      'quarter',
      'quarter',
    ])
    expect(names(restSpans(time(3, 4), 0, 2 * Q))).toEqual(['half'])
    expect(names(restSpans(time(2, 4), Q, 2 * Q))).toEqual(['quarter'])
  })

  it('counts dotted beats in compound metres', () => {
    expect(names(restSpans(time(6, 8), E, 6 * E))).toEqual([
      'quarter',
      'quarter.',
    ])
    expect(names(restSpans(time(12, 8), 0, 6 * E))).toEqual(['half.'])
  })

  it('counts eighths in 5/8', () => {
    expect(names(restSpans(time(5, 8), E, 5 * E))).toEqual([
      'eighth',
      'quarter',
      'eighth',
    ])
  })

  it('makes bar rest events for a whole bar', () => {
    let n = 0
    const [rest] = restEvents(time(3, 4), 0, 3 * Q, () => `r${++n}`)
    expect(rest!.notes[0]).toMatchObject({ id: 'r1', rest: { measure: true } })
    expect(rest!.ticks).toBe(3 * Q)
  })
})

describe('spansOf', () => {
  it('writes ticks as dotted and triplet lengths', () => {
    expect(names(spansOf(3 * E))).toEqual(['quarter.'])
    expect(spansOf(Q / 3)[0]!.length).toEqual({
      type: 'eighth',
      dots: 0,
      tuplet: { actual: 3, normal: 2 },
    })
    expect(names(spansOf(5 * Q))).toEqual(['whole', 'quarter'])
  })
})

describe('splitAtBarline', () => {
  const half: Event = {
    ticks: 2 * Q,
    length: { type: 'half', dots: 0 },
    notes: [
      {
        id: 'n1',
        pitch: { step: 'C', octave: 4 },
        notations: [],
        attrs: {},
        extra: [],
      },
    ],
    beams: [],
    lyrics: [],
  }

  it('ties the part past the barline into the next bar', () => {
    let n = 0
    const { here, carry } = splitAtBarline(
      half,
      3.5 * Q,
      4 * Q,
      () => `x${++n}`,
    )
    expect(names(here)).toEqual(['eighth'])
    expect(names(carry)).toEqual(['quarter.'])
    expect(here[0]!.notes[0]).toMatchObject({ id: 'n1', tieStart: true })
    expect(carry[0]!.notes[0]).toMatchObject({
      id: 'x1',
      tieStop: true,
      notations: [{ name: 'tied', attrs: { type: 'stop' } }],
    })
    expect(carry[0]!.notes[0]!.tieStart).toBeUndefined()
  })

  it('leaves a note that fits alone', () => {
    expect(splitAtBarline(half, 0, 4 * Q, () => 'x').here).toEqual([half])
  })
})

const measures = (bars: string[], attrs = '') => `<score-partwise>
  <part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list>
  <part id="P1">${bars
    .map(
      (body, i) =>
        `<measure number="${i + 1}"${i === 0 ? attrs : ''}>${
          i === 0
            ? '<attributes><divisions>1</divisions><time><beats>3</beats><beat-type>4</beat-type></time></attributes>'
            : ''
        }${body}</measure>`,
    )
    .join('')}</part></score-partwise>`
const note = (d = 1) =>
  `<note><pitch><step>C</step><octave>4</octave></pitch><duration>${d}</duration><voice>1</voice><type>quarter</type></note>`
const rest =
  '<note><rest measure="yes"/><duration>3</duration><voice>1</voice></note>'

describe('measures', () => {
  it('reads the time in force', () => {
    const part = readMusicXml(measures([note() + note(), note()])).parts[0]!
    const times = timesOf(part)
    expect(times[1]!.beats).toBe('3')
  })

  it('takes a pickup bar as long as what it holds', () => {
    const part = readMusicXml(measures([note(), note(3)], ' implicit="yes"'))
      .parts[0]!
    const [time] = timesOf(part)
    expect(capacity(part.measures[0]!, time!)).toBe(Q)
  })

  it('trims rest-only bars at the end, keeping empty bars before music', () => {
    const score = readMusicXml(
      measures([
        note(3),
        rest,
        note(3),
        rest,
        rest +
          '<barline location="right"><bar-style>light-heavy</bar-style></barline>',
      ]),
    )
    const trimmed = trimTrailingRests(score).parts[0]!.measures
    expect(trimmed.map((m) => m.attrs.number)).toEqual(['1', '2', '3'])
    expect(trimmed[2]!.barlines[0]!.attrs.location).toBe('right')
    expect(
      trimTrailingRests(readMusicXml(measures([rest, rest]))).parts[0]!
        .measures,
    ).toHaveLength(1)
  })
})
