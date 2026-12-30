import { describe, expect, it, vi } from 'vitest'
import { fakePlayer } from '../src'
import {
  barAt,
  handsFaded,
  handsMuted,
  leadIn,
  waitLabel,
  nextStop,
  loopBetween,
  loopLabel,
  loopRange,
  markedBeat,
  markedBpm,
  metronomeChoices,
  metronomeLine,
  type MarkedBeat,
  type Part,
  type Practice,
  beatWords,
  practice,
  practiceRecord,
  practisedLabel,
  resizeLoop,
  type PlaybackScore,
} from '@piano-staff/core'

// eight bars of 1 s at 120 quarter notes a minute; bar 5 is written "4a"
const score: PlaybackScore = {
  notes: [],
  measures: Array.from({ length: 8 }, (_, i) => ({
    index: i + 1,
    startMs: i * 1000,
    id: `m${i + 1}`,
    label: i === 4 ? '4a' : String(i + 1),
  })),
  beats: Array.from({ length: 16 }, (_, i) => ({
    timeMs: i * 500,
    downbeat: i % 2 === 0,
  })),
  durationMs: 8000,
}

async function session() {
  const player = fakePlayer()
  await player.load(score)
  return { player, p: practice(player, score) }
}

describe('bars and time', () => {
  it('finds the bar at a time', () => {
    expect(barAt(score.measures, 0).index).toBe(1)
    expect(barAt(score.measures, 2999).index).toBe(3)
    expect(barAt(score.measures, 3000).index).toBe(4)
    expect(barAt(score.measures, 99_999).index).toBe(8)
  })

  it('turns a loop of bars into time, the last bar ending the piece', () => {
    expect(loopRange(score, { from: 2, to: 3 })).toEqual({
      startMs: 1000,
      endMs: 3000,
    })
    expect(loopRange(score, { from: 8, to: 8 }).endMs).toBe(8000)
    expect(loopLabel(score, { from: 4, to: 5 })).toBe('4–4a')
    expect(loopLabel(score, { from: 2, to: 2 })).toBe('2')
  })

  it('reads the written tempo from the beats', () => {
    expect(markedBpm(score, 1200)).toBe(120)
  })

  it("counts the written tempo in the score's beat unit", () => {
    expect(markedBeat(score, 1200)).toMatchObject({ bpm: 120, quarters: 1 })
    // a 6/8 stretch counts dotted quarters, then 2/2 counts halves; a unit
    // the app doesn't draw (a whole note) counts quarters
    const units: PlaybackScore = {
      ...score,
      beatUnits: [
        { timeMs: 0, quarters: 1.5 },
        { timeMs: 4000, quarters: 2 },
        { timeMs: 6000, quarters: 4 },
      ],
    }
    expect(markedBeat(units, 1200)).toMatchObject({ bpm: 80, quarters: 1.5 })
    expect(markedBeat(units, 4000)).toMatchObject({ bpm: 60, quarters: 2 })
    expect(markedBeat(units, 7000)).toMatchObject({ bpm: 120, quarters: 1 })
    expect(markedBpm(units, 1200)).toBe(120)
    expect(beatWords(markedBeat(units, 0)!, 0.95)).toBe(
      '76 dotted quarter notes per minute',
    )
  })

  it('says how often the metronome clicks, by the beats of the time signature', () => {
    const half = (marked?: MarkedBeat) =>
      `${metronomeChoices(marked).at(-1)!.label}: ${metronomeLine('half', 0.5, marked)}`
    expect(half(markedBeat(score, 0))).toBe('½ beat: 120 clicks a minute')
    // 6/8: two dotted quarters a bar, three eighths in each
    const jig = {
      ...score,
      beats: score.beats.map((b) => ({ ...b, quarters: 1.5, parts: 3 })),
    }
    expect(half(markedBeat(jig, 0))).toBe('⅓ beat: 180 clicks a minute')
    expect(markedBpm(jig, 0)).toBe(180)
  })
})

describe('practice', () => {
  it('plays, pauses and follows the player clock', async () => {
    const { player, p } = await session()
    p.play()
    player.advance(1500)
    p.tick()
    expect(p.state.positionMs).toBe(1500)
    expect(p.bar().index).toBe(2)
    p.pause()
    player.advance(1000)
    p.tick()
    expect(p.state).toMatchObject({ playing: false, positionMs: 1500 })
  })

  it('loops by bars and moves a playhead outside the loop to its start', async () => {
    const { player, p } = await session()
    p.setLoop({ from: 5, to: 3 })
    expect(p.state.loop).toEqual({ from: 3, to: 5 })
    expect(p.state.positionMs).toBe(2000)
    p.play()
    player.advance(3500)
    p.tick()
    expect(p.state.positionMs).toBe(2500)
    expect(p.state.playing).toBe(true)
    p.restart()
    expect(p.state.positionMs).toBe(2000)
  })

  it('slows the tempo within its range in steps', async () => {
    const { player, p } = await session()
    p.setTempo(0.5)
    p.play()
    player.advance(1000)
    p.tick()
    expect(p.state.positionMs).toBe(500)
    p.setTempo(0.83)
    expect(p.state.tempo).toBeCloseTo(0.85)
    p.setTempo(0.1)
    expect(p.state.tempo).toBe(0.5)
    p.setTempo(3)
    expect(p.state.tempo).toBe(1)
  })

  it('plays the chosen hand and sets the metronome on the player', async () => {
    const { player, p } = await session()
    p.setHands('rh')
    p.setMetronome('half')
    expect([...player.muted]).toEqual(['lh'])
    expect(player.metronome).toBe('half')
    expect(p.state.muted).toEqual({ rh: false, lh: true })
  })

  it('turns the app sound off, leaving the metronome', async () => {
    const { player, p } = await session()
    p.setMetronome('half')
    p.setAppSound(false)
    expect(player).toMatchObject({ appSound: false, metronome: 'half' })
    expect(p.state.appSound).toBe(false)
  })

  it('stops at the end of the piece and plays again from the start', async () => {
    const { player, p } = await session()
    p.seekBar(8)
    p.play()
    player.advance(1500)
    p.tick()
    expect(p.state).toMatchObject({
      playing: false,
      ended: true,
      positionMs: 8000,
    })
    expect(p.bar().label).toBe('8')
    p.play()
    expect(p.state).toMatchObject({ playing: true, ended: false })
    expect(player.position()).toBe(0)
  })

  it('steps by bars, going back to the bar start first', async () => {
    const { p } = await session()
    p.next()
    p.next()
    expect(p.state.positionMs).toBe(2000)
    p.seek(2800)
    p.previous()
    expect(p.state.positionMs).toBe(2000)
    p.previous()
    expect(p.state.positionMs).toBe(1000)
  })

  it('stops following when the learner scrolls, until the playhead moves', async () => {
    const { p } = await session()
    p.stopFollowing()
    expect(p.state.follow).toBe(false)
    p.next()
    expect(p.state.follow).toBe(true)
  })

  it('applies saved settings to a newly loaded player', async () => {
    const { player, p } = await session()
    Object.assign(p.state, {
      tempo: 0.75,
      metronome: 'half',
      positionMs: 3000,
      hands: 'lh',
      appSound: false,
    })
    p.apply()
    expect(player.tempo).toBe(0.75)
    expect(player.position()).toBe(3000)
    expect([...player.muted]).toEqual(['rh'])
    expect(player.appSound).toBe(false)
  })
})

describe('lead-in measure', () => {
  async function leading(soundDelayMs = 0) {
    const player = fakePlayer()
    await player.load(score)
    let clock = 0
    const p = practice(player, score, undefined, () => clock, {
      soundDelayMs: () => soundDelayMs,
    })
    p.setLeadIn(true)
    const wait = (ms: number) => {
      clock += ms
      p.tick()
    }
    return { player, p, wait }
  }

  it("is one bar of the first measure's meter at the written tempo", () => {
    expect(leadIn(score)).toEqual({ beats: 2, beatMs: 500, ms: 1000 })
    // a one-beat pickup counts the full bar after it
    const pickup: PlaybackScore = {
      ...score,
      measures: score.measures.map((m, i) => ({
        ...m,
        startMs: i === 0 ? 0 : 500 + (i - 1) * 1000,
      })),
    }
    expect(leadIn(pickup).beats).toBe(2)
    expect(leadIn({ ...score, beats: [] })).toEqual({
      beats: 4,
      beatMs: 500,
      ms: 2000,
    })
  })

  it('plays before the start, counted in, holding the position', async () => {
    const { player, p, wait } = await leading()
    p.setTempo(0.5)
    p.play()
    expect(p.state.leadInMs).toBe(1000)
    expect(player.counting).toEqual({ beats: 2, beatMs: 1000 })
    expect(player.playing()).toBe(false)
    wait(1500)
    expect(p.state.leadInMs).toBe(250)
    expect(p.state.positionMs).toBe(0)
    wait(600)
    expect(p.state.leadInMs).toBe(0)
    expect(player.playing()).toBe(true)
  })

  it('comes again on restart and play again, never on resume or loop wrap', async () => {
    const { player, p, wait } = await leading()
    p.play()
    wait(1000)
    player.advance(1500)
    p.tick()
    p.pause()
    p.play()
    expect(p.state.leadInMs).toBe(0)
    // a loop of bars 1-2 going back to its start
    p.setLoop({ from: 1, to: 2 })
    player.advance(2500)
    p.tick()
    expect(p.state.leadInMs).toBe(0)
    p.setLoop(null)
    p.restart()
    expect(p.state.leadInMs).toBe(1000)
    expect(player.playing()).toBe(false)
    wait(1000)
    p.seekBar(3)
    p.previous()
    p.previous()
    p.previous()
    expect(p.state.positionMs).toBe(0)
    expect(p.state.leadInMs).toBe(0)
    player.advance(9000)
    p.tick()
    expect(p.state.ended).toBe(true)
    p.play()
    expect(p.state.leadInMs).toBe(1000)
  })

  it('plays before every round of a loop, in the sheet view too', async () => {
    const { player, p, wait } = await leading()
    p.setLeadIn(false)
    p.setLoopLeadIn(true)
    p.setLoop({ from: 3, to: 4 })
    expect(p.state.positionMs).toBe(2000)
    p.play()
    for (let round = 0; round < 3; round++) {
      expect(p.state.leadInMs).toBe(1000)
      expect(player.playing()).toBe(false)
      expect(player.counting).toEqual({ beats: 2, beatMs: 500 })
      wait(1000)
      expect(player.playing()).toBe(true)
      player.advance(1900)
      p.tick()
      expect(p.state.positionMs).toBe(3900)
      player.advance(200)
      p.tick()
      expect(p.state.positionMs).toBe(2000)
      expect(p.state.playing).toBe(true)
    }
    // switching views during it doesn't cut it short, and a restart has it
    p.setLeadIn(false)
    expect(p.state.leadInMs).toBe(1000)
    wait(1000)
    player.advance(500)
    p.tick()
    p.restart()
    expect(p.state.leadInMs).toBe(1000)
    wait(1000)
    // a resume in the middle of the loop plays on at once
    player.advance(500)
    p.tick()
    p.pause()
    p.play()
    expect(p.state.leadInMs).toBe(0)
    // switched off, the loop goes straight round
    p.setLoopLeadIn(false)
    player.advance(1600)
    p.tick()
    expect(p.state.positionMs).toBe(2100)
    expect(p.state.leadInMs).toBe(0)
  })

  it("holds a loop round's lead-in when paused, and a restart rests at its start", async () => {
    const { player, p, wait } = await leading()
    p.setLeadIn(false)
    p.setLoopLeadIn(true)
    p.setLoop({ from: 3, to: 4 })
    p.play()
    wait(700)
    p.pause()
    expect(p.state.leadInMs).toBe(300)
    expect(p.state.positionMs).toBe(2000)
    // Play goes on from there, the count-in with it
    wait(5000)
    p.play()
    expect(p.state.leadInMs).toBe(300)
    expect(player.counting).toEqual({ beats: 2, beatMs: 500, sinceMs: 700 })
    wait(300)
    expect(player.playing()).toBe(true)
    player.advance(500)
    p.tick()
    // paused in the music, it is where it was
    p.pause()
    expect(p.state.leadInMs).toBe(0)
    expect(p.state.positionMs).toBe(2500)
    // back to the start while paused: the empty measure's start, silent
    p.restart()
    expect(p.state.leadInMs).toBe(1000)
    expect(p.state.playing).toBe(false)
    expect(player.playing()).toBe(false)
    p.play()
    wait(400)
    // and in the middle of it, from its beginning again
    p.restart()
    expect(p.state.leadInMs).toBe(1000)
    // moving the playhead, a scrub, or switching it off leaves it
    p.pause()
    p.seekBar(4)
    expect(p.state.leadInMs).toBe(0)
    expect(player.playing()).toBe(false)
    p.restart()
    p.scrubStart()
    expect(p.state.leadInMs).toBe(0)
    p.scrubEnd()
    p.restart()
    p.setLoopLeadIn(false)
    expect(p.state.leadInMs).toBe(0)
    p.restart()
    expect(p.state.leadInMs).toBe(0)
  })

  it('goes round when the clock ran past the loop before the stop, not after it', async () => {
    const { player, p, wait } = await leading()
    p.setLoopLeadIn(true)
    p.setLoop({ from: 3, to: 4 })
    p.play()
    wait(1000)
    player.advance(1000)
    const { position } = player
    player.position = () => 4030
    p.tick()
    player.position = position
    player.advance(1000)
    p.tick()
    expect(p.state.ended).toBe(false)
    expect(p.state.leadInMs).toBe(1000)
    // played on from the measure after the loop, the piece ends
    p.seekBar(5)
    player.advance(5000)
    p.tick()
    expect(p.state.ended).toBe(true)
  })

  it('has rounds up to the last measure, and ends the piece without a loop', async () => {
    const { player, p, wait } = await leading()
    p.setLoopLeadIn(true)
    p.setLoop({ from: 8, to: 8 })
    p.play()
    wait(1000)
    player.advance(1100)
    p.tick()
    expect(p.state.ended).toBe(false)
    expect(p.state.leadInMs).toBe(1000)
    wait(1000)
    p.setLoop(null)
    player.advance(1100)
    p.tick()
    expect(p.state.ended).toBe(true)
  })

  it('is skipped with the lead-in off, and ends at once when switched off', async () => {
    const { player, p } = await leading()
    p.play()
    p.setLeadIn(false)
    expect(p.state.leadInMs).toBe(0)
    expect(player.playing()).toBe(true)
    p.pause()
    p.restart()
    p.play()
    expect(p.state.leadInMs).toBe(0)
  })

  it("is one bar of the playhead's measure mid-piece", () => {
    // bar 3 in 3/4 at 60 a minute (beats of 1 s), the rest in 2/4 at 120
    const changing: PlaybackScore = {
      ...score,
      measures: score.measures.map((m, i) => ({
        ...m,
        startMs: i < 3 ? i * 1000 : 2000 + 3000 + (i - 3) * 1000,
      })),
      beats: [
        ...[0, 500, 1000, 1500].map((timeMs) => ({ timeMs, downbeat: false })),
        ...[2000, 3000, 4000].map((timeMs) => ({ timeMs, downbeat: false })),
        ...[5000, 5500, 6000].map((timeMs) => ({ timeMs, downbeat: false })),
      ],
    }
    expect(leadIn(changing, 2500)).toEqual({
      beats: 3,
      beatMs: 1000,
      ms: 3000,
    })
    expect(leadIn(changing, 5200)).toEqual({ beats: 2, beatMs: 500, ms: 1000 })
    expect(leadIn(score, 3400)).toEqual(leadIn(score))
  })

  it('starts the music as much before its end as the sound comes late', async () => {
    const { player, p, wait } = await leading(180.1)
    const countIn = vi.spyOn(player, 'countIn')
    const play = vi.spyOn(player, 'play')
    p.setTempo(0.5)
    p.play()
    // every beat clicks, the first at once
    expect(countIn).toHaveBeenLastCalledWith(2, 1000, 0)
    expect(p.state.leadInMs).toBeCloseTo(1090.05)
    wait(1990)
    expect(player.playing()).toBe(false)
    wait(20)
    expect(player.playing()).toBe(true)
    // it goes on down to where the music is heard
    expect(p.state.leadInMs).toBeCloseTo(85.05)
    wait(100)
    wait(80)
    expect(p.state.leadInMs).toBe(0)
    expect(play).toHaveBeenCalledOnce()
  })

  it('in wait mode starts the music at its end, where it may stop at once', async () => {
    const { player, p, wait } = await leading(180)
    p.setWait(true)
    p.play()
    wait(990)
    expect(player.playing()).toBe(false)
    wait(10)
    expect(player.playing()).toBe(true)
  })

  it('comes before every Play with Countdown after a pause on, from the start of its measure', async () => {
    const { player, p, wait } = await leading()
    p.setLeadIn(true, true)
    p.seekBar(4)
    p.seek(3400)
    p.play()
    expect(p.state.leadInMs).toBe(1000)
    expect(player.playing()).toBe(false)
    expect(p.state.positionMs).toBe(3000)
    wait(1000)
    expect(p.state.leadInMs).toBe(0)
    expect(player.position()).toBe(3000)
    expect(player.playing()).toBe(true)
    player.advance(300)
    p.tick()
    p.pause()
    p.play()
    expect(p.state.leadInMs).toBe(1000)
    expect(p.state.positionMs).toBe(3000)
    wait(1000)
    // a loop wrap plays on at once
    p.setLoop({ from: 4, to: 5 })
    player.advance(2200)
    p.tick()
    expect(p.state.positionMs).toBeLessThan(4000)
    expect(p.state.leadInMs).toBe(0)
    // in the sheet view (lead-in off) a Play never waits, nor goes back
    p.pause()
    const { positionMs } = p.state
    p.setLeadIn(false, true)
    p.play()
    expect(p.state.leadInMs).toBe(0)
    expect(p.state.positionMs).toBe(positionMs)
  })

  it('ends when the playhead moves', async () => {
    const { player, p } = await leading()
    p.play()
    p.next()
    expect(p.state.leadInMs).toBe(0)
    expect(player.playing()).toBe(true)
    expect(player.position()).toBe(1000)
  })
})

describe('drawing and resizing a loop', () => {
  it('spans whole bars from the pressed bar to the bar under the pointer', () => {
    expect(loopBetween(3, 6)).toEqual({ from: 3, to: 6 })
    expect(loopBetween(6, 3)).toEqual({ from: 3, to: 6 })
    expect(loopBetween(4, 4)).toEqual({ from: 4, to: 4 })
  })

  it('moves one end and keeps at least one bar', () => {
    const loop = { from: 3, to: 6 }
    expect(resizeLoop(loop, 'from', 1)).toEqual({ from: 1, to: 6 })
    expect(resizeLoop(loop, 'from', 8)).toEqual({ from: 6, to: 6 })
    expect(resizeLoop(loop, 'to', 7)).toEqual({ from: 3, to: 7 })
    expect(resizeLoop(loop, 'to', 1)).toEqual({ from: 3, to: 3 })
  })
})

describe('dragging the playhead', () => {
  it('pauses while it moves and plays on from where it is let go', async () => {
    const { player, p } = await session()
    p.play()
    player.advance(500)
    p.tick()
    p.scrubStart()
    expect(player.playing()).toBe(false)
    p.seek(2500)
    p.seekBar(6)
    // silent: the player is neither playing nor moved until it is let go
    expect(player.playing()).toBe(false)
    expect(player.position()).toBe(500)
    expect(p.state.positionMs).toBe(5000)
    p.scrubEnd()
    expect(player.playing()).toBe(true)
    expect(player.position()).toBe(5000)
    expect(p.state.playing).toBe(true)
  })

  it('stays paused when it was paused', async () => {
    const { player, p } = await session()
    p.scrubStart()
    p.seekBar(3)
    p.scrubEnd()
    expect(player.playing()).toBe(false)
    expect(player.position()).toBe(2000)
    expect(p.state).toMatchObject({ playing: false, positionMs: 2000 })
  })
})


describe('practice records', () => {
  it('records the position and keeps the last loop after it is off', () => {
    const first = practiceRecord(
      'piece',
      score,
      { positionMs: 4500, loop: { from: 4, to: 5 } },
      undefined,
      new Date('2026-10-20T10:00:00Z'),
    )
    expect(first).toMatchObject({
      bar: '4a',
      lastBar: '8',
      loop: { from: 4, to: 5, label: '4–4a' },
    })
    expect(first.progress).toBeCloseTo(4500 / 8000)
    const later = practiceRecord(
      'piece',
      score,
      { positionMs: 1000, loop: null },
      first,
      new Date('2026-10-21T10:00:00Z'),
    )
    expect(later).toMatchObject({
      id: first.id,
      createdAt: first.createdAt,
      loop: first.loop,
      bar: '2',
    })
    expect(later.updatedAt).not.toBe(first.updatedAt)
  })

  it('says when a piece was last practised', () => {
    const now = new Date('2026-10-24T18:00:00')
    expect(practisedLabel('2026-10-24T08:05:00', now)).toBe('Today, 08:05')
    expect(practisedLabel('2026-10-23T23:00:00', now)).toBe('Yesterday')
    expect(practisedLabel('2026-10-20T08:00:00', now)).toBe('4 days ago')
    expect(practisedLabel('2026-10-02T08:00:00', now)).toBe('2 Oct')
    expect(practisedLabel('2025-12-30T08:00:00', now)).toBe('30 Dec 2025')
  })
})

it('plays on past a loop from a playhead set after it', async () => {
  const player = fakePlayer()
  await player.load(score)
  const p = practice(player, score)
  p.setLoop({ from: 1, to: 1 })
  p.play()
  const end = loopRange(score, { from: 1, to: 1 }).endMs
  // past the loop: on to the end, not back to its start
  p.seek(end + 100)
  player.advance(200)
  p.tick()
  expect(p.state.positionMs).toBeGreaterThan(end + 100)
  // set before it again, it loops
  p.seek(0)
  player.advance(end + 50)
  p.tick()
  expect(p.state.positionMs).toBeLessThan(end)
})

describe('wait mode', () => {
  const note = (timeMs: number, pitch: number, part: Part) => ({
    timeMs,
    durationMs: 400,
    keyMs: 400,
    pitch,
    velocity: 80,
    part,
  })
  // C4 alone, then a chord in both hands, then the left hand alone
  const piece: PlaybackScore = {
    ...score,
    notes: [
      note(0, 60, 'rh'),
      note(1000, 64, 'rh'),
      note(1000, 67, 'rh'),
      note(1004, 48, 'lh'),
      note(1500, 50, 'lh'),
      note(2500, 72, 'rh'),
    ],
  }
  async function waiting() {
    const player = fakePlayer()
    await player.load(piece)
    const p = practice(player, piece)
    p.setWait(true)
    return { player, p }
  }

  it('stops at the first note and stays until its key is played', async () => {
    const { player, p } = await waiting()
    p.play()
    p.tick()
    expect(p.state.waiting).toMatchObject({ timeMs: 0, pitches: [60] })
    player.advance(500)
    p.tick()
    expect(p.state.positionMs).toBe(0)
    expect(p.keyDown(61)).toBe('wrong')
    expect(p.state.waiting).not.toBeNull()
    expect(p.keyDown(60)).toBe('right')
    expect(p.state.waiting).toBeNull()
    expect(player.playing()).toBe(true)
    expect(p.state.playing).toBe(true)
  })

  it('stops earlier before a note for a player that hears of it late', async () => {
    const player = fakePlayer()
    await player.load(piece)
    const p = practice(player, piece, undefined, undefined, { waitLeadMs: 120 })
    p.setWait(true)
    p.play()
    p.tick()
    p.keyDown(60)
    player.advance(870)
    p.tick()
    expect(p.state.waiting).toBeNull()
    player.advance(20)
    p.tick()
    expect(p.state.waiting).toMatchObject({ timeMs: 1000 })
    expect(p.state.positionMs).toBe(1000)
  })

  it('stops earlier by as much as the sound comes late, so the note is never sent', async () => {
    const player = fakePlayer()
    await player.load(piece)
    let late = 0
    const p = practice(player, piece, undefined, undefined, {
      soundDelayMs: () => late,
    })
    p.setWait(true)
    p.play()
    p.tick()
    p.keyDown(60)
    // headphones calibrated meanwhile
    late = 200
    player.advance(740)
    p.tick()
    expect(p.state.waiting).toBeNull()
    player.advance(30)
    p.tick()
    expect(p.state.waiting).toMatchObject({ timeMs: 1000 })
  })

  it('waits for every key of a chord in both hands for Both, the app silent', async () => {
    const { player, p } = await waiting()
    p.play()
    p.tick()
    p.keyDown(60)
    player.advance(990)
    p.tick()
    expect(p.state.waiting).toMatchObject({ timeMs: 1000 })
    expect([...p.state.waiting!.pitches].sort()).toEqual([48, 64, 67])
    p.keyDown(67)
    p.keyDown(48)
    expect(p.state.waiting).not.toBeNull()
    p.keyDown(64)
    expect(p.state.waiting).toBeNull()
    expect([...player.muted].sort()).toEqual(['lh', 'rh'])
  })

  it('goes on from a chord only when its keys are down together', async () => {
    const { player, p } = await waiting()
    p.play()
    p.tick()
    p.keyDown(60)
    p.keyUp(60)
    player.advance(990)
    p.tick()
    // one after another, each let go before the next: still waiting
    for (const key of [64, 67, 48]) {
      p.keyDown(key)
      p.keyUp(key)
    }
    expect(p.state.waiting).toMatchObject({ timeMs: 1000 })
    // a staggered press, all held: goes on
    p.keyDown(48)
    p.keyDown(64)
    expect(p.state.waiting).not.toBeNull()
    p.keyDown(67)
    expect(p.state.waiting).toBeNull()
  })

  it('waits only for the hand the learner plays, the app playing the other', async () => {
    const { player, p } = await waiting()
    p.setHands('lh')
    expect([...player.muted]).toEqual(['lh'])
    p.play()
    player.advance(990)
    p.tick()
    expect(p.state.waiting).toMatchObject({ timeMs: 1004, pitches: [48] })
    expect(p.keyDown(64)).toBe('wrong')
    p.keyDown(48)
    // goes on from the stop, so the right hand's chord still sounds
    expect(p.state.positionMs).toBe(1004)
    player.advance(490)
    p.tick()
    expect(p.state.waiting).toMatchObject({ timeMs: 1500, pitches: [50] })
  })

  it('goes back to the loop start and waits there again', async () => {
    const { player, p } = await waiting()
    p.setHands('lh')
    p.setLoop({ from: 1, to: 2 })
    p.play()
    player.advance(990)
    p.tick()
    p.keyDown(48)
    player.advance(490)
    p.tick()
    p.keyDown(50)
    // past the loop's end, back to 100 ms into bar 1
    player.advance(600)
    p.tick()
    expect(p.state.waiting).toBeNull()
    expect(p.state.positionMs).toBe(100)
    player.advance(890)
    p.tick()
    expect(p.state.waiting).toMatchObject({ timeMs: 1004, pitches: [48] })
  })

  it('waits at the first notes after the lead-in', async () => {
    const player = fakePlayer()
    await player.load(piece)
    let clock = 0
    const p = practice(player, piece, undefined, () => clock)
    p.setWait(true)
    p.setLeadIn(true)
    p.play()
    p.tick()
    expect(p.state.waiting).toBeNull()
    expect(p.keyDown(60)).toBeUndefined()
    clock = 1000
    p.tick()
    p.tick()
    expect(p.state.waiting).toMatchObject({ timeMs: 0, pitches: [60] })
  })

  it('does not stop for keys played in time', async () => {
    const { player, p } = await waiting()
    p.play()
    p.tick()
    p.keyDown(60)
    player.advance(850)
    p.tick()
    for (const key of [64, 67, 48]) expect(p.keyDown(key)).toBe('right')
    player.advance(120)
    p.tick()
    expect(p.state.waiting).toBeNull()
    player.advance(200)
    p.tick()
    expect(p.state.positionMs).toBeGreaterThan(1100)
  })

  it('goes on when switched off while waiting, and lets go on pause', async () => {
    const { p } = await waiting()
    p.play()
    p.tick()
    p.setWait(false)
    expect(p.state.waiting).toBeNull()
    expect(p.state.playing).toBe(true)
    p.setWait(true)
    p.seek(0)
    p.tick()
    expect(p.state.waiting).not.toBeNull()
    p.pause()
    expect(p.state).toMatchObject({ playing: false, waiting: null })
  })

  it('pauses without a keyboard: plays on, keeping the hands the app plays', async () => {
    const { player, p } = await waiting()
    p.setHands('rh')
    p.play()
    p.tick()
    expect(p.state.waiting).not.toBeNull()
    p.setWaitPaused(true)
    expect(p.state).toMatchObject({ waiting: null, playing: true, wait: true })
    expect([...player.muted]).toEqual(['rh'])
    player.advance(1200)
    p.tick()
    expect(p.state.waiting).toBeNull()
    p.setWaitPaused(false)
    player.advance(1300)
    p.tick()
    expect(p.state.waiting).toMatchObject({ timeMs: 2500, pitches: [72] })
  })

  it('words the hands by what the learner does', () => {
    expect(handsMuted('rh', false)).toEqual({ rh: false, lh: true })
    expect(handsMuted('rh', true)).toEqual({ rh: true, lh: false })
    expect(handsMuted('both', false)).toEqual({ rh: false, lh: false })
    expect(handsMuted('both', true)).toEqual({ rh: true, lh: true })
    // the hand not chosen is faded either way
    expect(handsFaded('rh')).toEqual({ rh: false, lh: true })
    expect(handsFaded('both')).toEqual({ rh: false, lh: false })
  })

  it('names the keys to play, a chord together', () => {
    expect(waitLabel({ names: ['C4'] })).toBe('Play C4 to go on')
    const names = ['A♭4', 'C5', 'F5']
    expect(waitLabel({ names })).toBe('Play A♭4, C5 and F5 together to go on')
    expect(waitLabel({ names, rolled: true })).toBe(
      'Play A♭4, C5 and F5 to go on',
    )
  })

  it.each([
    ['together', (p: Practice) => [60, 64, 67].forEach((k) => p.keyDown(k))],
    // too wide to hold
    [
      'one after another',
      (p: Practice) =>
        [60, 64, 67].forEach((k) => {
          p.keyDown(k)
          p.keyUp(k)
        }),
    ],
  ])('takes a rolled chord played %s as one stop', async (_, play) => {
    const player = fakePlayer()
    const rolled = (timeMs: number, pitch: number) => ({
      ...note(timeMs, pitch, 'rh'),
      chordMs: 500,
    })
    const tune = {
      ...score,
      notes: [
        rolled(500, 60),
        rolled(530, 64),
        rolled(560, 67),
        note(1000, 72, 'rh'),
      ],
    }
    await player.load(tune)
    const p = practice(player, tune)
    p.setWait(true)
    p.play()
    player.advance(500)
    p.tick()
    expect(p.state.waiting).toMatchObject({ timeMs: 500, pitches: [60, 64, 67] })
    play(p)
    expect(p.state.waiting).toBeNull()
    player.advance(500)
    p.tick()
    expect(p.state.waiting).toMatchObject({ timeMs: 1000, pitches: [72] })
  })

  it('waits for every note of a score without hands, and the app plays none', async () => {
    const player = fakePlayer()
    const tune = {
      ...score,
      notes: [note(500, 60, 'other'), note(1000, 64, 'other')],
    }
    await player.load(tune)
    const p = practice(player, tune)
    p.apply()
    expect(player.muted.has('other')).toBe(false)
    p.setWait(true)
    expect(player.muted.has('other')).toBe(true)
    expect(nextStop(tune.notes, 501, p.state.muted, false)?.pitches).toEqual([
      64,
    ])
    // a singer beside a piano's hands is not the learner's
    const song = [note(0, 72, 'other'), note(500, 60, 'rh')]
    expect(nextStop(song, 0, p.state.muted)?.pitches).toEqual([60])
  })

  it('names a stop as the score writes it, by MIDI without a name', () => {
    const notes = [
      { ...note(0, 72, 'rh'), name: 'C5' },
      { ...note(0, 68, 'rh'), name: 'A♭4' },
      note(0, 61, 'rh'),
    ]
    expect(nextStop(notes, 0, handsMuted('both', true))).toMatchObject({
      pitches: [61, 68, 72],
      names: ['C♯4', 'A♭4', 'C5'],
    })
  })
})
