import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pianoToPreset, type SmplrPreset } from 'smplr'
import { drillItems, itemPitches, type PlaybackScore } from '@piano-staff/core'
import {
  samplesFor,
  sampleRequest,
  smplrNoteSound,
  smplrPlayer,
} from '../src/player'
import { layerFiles } from '../src/samples'

// the real Sequencer on a silent piano and an audio clock that follows the
// fake timers; the piano's notes and the clicks are kept as they start, with
// how many regions the piano had been given when each note started
const struck: { note: string | number; time?: number; regions: number }[] = []
const clicks: number[] = []
// what the pianos were last given to play
let committed: SmplrPreset | undefined
vi.mock('smplr', async (actual) => ({
  ...(await actual<typeof import('smplr')>()),
  Instrument:
    (
      plugin: (c: unknown, o: unknown, smplr: Record<string, unknown>) => void,
    ) =>
    (context: unknown) => {
      const smplr = {
        loadInstrument: async (preset: SmplrPreset) => {
          committed = preset
        },
        start: (e: { note: string | number; time?: number }) => {
          const regions = (committed?.groups ?? []).flatMap((g) => g.regions)
          struck.push({ ...e, regions: regions.length })
        },
      }
      plugin(context, {}, smplr)
      return smplr
    },
}))

const full = pianoToPreset({
  baseUrl: '',
  formats: ['ogg'],
  detune: 0,
  decayTime: 0.5,
})
const fileOf = (url: string) =>
  decodeURIComponent(url.slice(url.lastIndexOf('/') + 1))
// a sample loader that answers at once
const answer = async () => new Response(new ArrayBuffer(8))

const node = () => ({
  connect: () => node(),
  disconnect: () => {},
  start: (time: number) => clicks.push(time),
  stop: () => {},
  frequency: {},
  gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
})
class FakeAudioContext {
  baseLatency = 0
  outputLatency = 0
  static made: FakeAudioContext[] = []
  sampleRate = 8000
  destination = node()
  state = 'running'
  // Safari's: the moment the sound is handed to the speakers
  getOutputTimestamp = () => ({
    contextTime: this.currentTime,
    performanceTime: performance.now(),
  })
  /** the clock's reading once it stands still */
  stands?: number
  constructor() {
    FakeAudioContext.made.push(this)
  }
  get currentTime() {
    return this.stands ?? Date.now() / 1000
  }
  resume = async () => {}
  close = async () => {}
  createGain = node
  createBufferSource = node
  createBiquadFilter = node
  createBuffer = (_: number, length: number) => ({
    getChannelData: () => new Float32Array(length),
  })
  decodeAudioData = async () => ({})
}

// one quarter note: the piece ends 1 s in
const score = {
  notes: [{ pitch: 60, part: 'rh', timeMs: 0, durationMs: 1000, velocity: 80 }],
  beats: [{ timeMs: 0, downbeat: true }],
} as unknown as PlaybackScore

describe('smplrPlayer', () => {
  beforeEach(() => {
    struck.length = 0
    clicks.length = 0
    vi.useFakeTimers()
    vi.stubGlobal('AudioContext', FakeAudioContext)
    vi.stubGlobal('OfflineAudioContext', FakeAudioContext)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  // Safari stops a context for good after a long time in the background
  it.each<[string, { state?: string }]>([
    ['is interrupted', { state: 'interrupted' }],
    ['says it runs but stands still', {}],
  ])('plays on a new context when the old one %s', async (_, how) => {
    const player = smplrPlayer(`/${_}`, answer)
    FakeAudioContext.made = []
    await player.load(score)
    const [old] = FakeAudioContext.made
    player.play(0)
    await vi.advanceTimersByTimeAsync(300)
    player.pause()
    Object.assign(old!, how, { stands: old!.currentTime })
    // a first press on one that stands still can't tell yet
    if (!how.state) {
      player.play(0)
      await vi.advanceTimersByTimeAsync(1500)
      player.pause()
    }
    struck.length = 0
    player.play(0)
    await vi.advanceTimersByTimeAsync(500)
    expect(player.playing()).toBe(true)
    expect(player.position()).toBeGreaterThan(300)
    expect(struck.map((s) => s.note)).toEqual([60])
    smplrNoteSound(`/${_}`, answer).play([72])
    await vi.advanceTimersByTimeAsync(100)
    expect(struck.map((s) => s.note)).toEqual([60, 72])
  })

  const nearTheEnd = async () => {
    const player = smplrPlayer('/samples', answer)
    await player.load(score)
    player.play(0)
    // the sequencer looks 200 ms ahead, so by now it has timed the piece's end
    vi.advanceTimersByTime(900)
    return player
  }

  it('keeps only the samples of the open piece and the notes asked for', async () => {
    const asked: string[] = []
    const load = async (url: string) => {
      asked.push(fileOf(url))
      return answer()
    }
    const given = () => new Set(committed!.groups.flatMap((g) => g.regions.map((r) => r.sample)))
    const of = (...notes: { pitch: number; velocity: number }[]) => new Set(samplesFor(full, notes))
    const piece = (pitch: number) =>
      ({ ...score, notes: [{ ...score.notes[0]!, pitch }] }) as PlaybackScore
    const player = smplrPlayer('/only', load)
    await player.load(piece(60))
    await smplrNoteSound('/only', load).load([[84]])
    await vi.advanceTimersByTimeAsync(5000)
    expect(given()).toEqual(of({ pitch: 60, velocity: 80 }, { pitch: 84, velocity: 89 }))
    await player.load(piece(36))
    expect(given()).toEqual(of({ pitch: 36, velocity: 80 }, { pitch: 84, velocity: 89 }))
    // one let go is loaded again
    const before = asked.length
    await player.load(piece(60))
    expect(asked.length).toBeGreaterThan(before)
    expect(given()).toEqual(of({ pitch: 60, velocity: 80 }, { pitch: 84, velocity: 89 }))
  })

  it('stops at the end of a loop played once, silent past it', async () => {
    const note = (pitch: number, timeMs: number) => ({
      pitch,
      part: 'rh',
      timeMs,
      durationMs: 500,
      velocity: 80,
    })
    const player = smplrPlayer('/samples', answer)
    await player.load({
      notes: [note(60, 0), note(62, 500), note(64, 1000), note(65, 1500)],
      beats: [0, 500, 1000, 1500].map((timeMs) => ({ timeMs })),
    } as unknown as PlaybackScore)
    player.setMetronome('beat')
    const loop = { startMs: 0, endMs: 1000 }
    player.setLoop({ ...loop, once: true })
    player.play(0)
    vi.advanceTimersByTime(1100)
    expect(player.playing()).toBe(false)
    expect(struck.map((s) => s.note)).toEqual([60, 62])
    expect(clicks).toHaveLength(2)
    // made an ordinary loop just before its end, it goes round
    player.play(0)
    vi.advanceTimersByTime(900)
    player.setLoop(loop)
    vi.advanceTimersByTime(300)
    expect(player.playing()).toBe(true)
    // and without a loop the piece plays on
    player.stop()
    player.setLoop({ ...loop, once: true })
    player.play(0)
    vi.advanceTimersByTime(900)
    player.setLoop(null)
    struck.length = 0
    vi.advanceTimersByTime(300)
    expect(player.playing()).toBe(true)
    expect(struck.map((s) => s.note)).toEqual([64])
  })

  it('keeps playing after a stop and a quick restart near the end', async () => {
    const player = await nearTheEnd()
    player.stop()
    player.play(0)
    vi.advanceTimersByTime(300)
    expect(player.playing()).toBe(true)
    expect(player.position()).toBeGreaterThan(250)
  })

  it('keeps playing after a pause and play near the end', async () => {
    const player = await nearTheEnd()
    player.pause()
    player.play(0)
    vi.advanceTimersByTime(300)
    expect(player.playing()).toBe(true)
  })

  it('keeps playing after a seek back near the end', async () => {
    const player = await nearTheEnd()
    player.seek(0)
    vi.advanceTimersByTime(300)
    expect(player.playing()).toBe(true)
  })

  it('still stops at the end of the piece', async () => {
    const player = await nearTheEnd()
    player.stop()
    player.play(0)
    vi.advanceTimersByTime(1300)
    expect(player.playing()).toBe(false)
    expect(player.position()).toBe(0)
  })

  // a note every quarter second for 10 s, a beat every second
  const long = {
    notes: Array.from({ length: 40 }, (_, i) => ({
      pitch: 40 + i,
      part: 'rh',
      timeMs: i * 250,
      durationMs: 200,
      velocity: 80,
    })),
    beats: Array.from({ length: 10 }, (_, i) => ({
      timeMs: i * 1000,
      downbeat: i % 4 === 0,
    })),
  } as unknown as PlaybackScore
  const counts = (values: unknown[]) =>
    values.reduce<Map<unknown, number>>(
      (m, v) => m.set(v, (m.get(v) ?? 0) + 1),
      new Map(),
    )

  it('starts each note once when the tempo changes while playing', async () => {
    const player = smplrPlayer('/samples', answer)
    await player.load(long)
    player.play(0)
    // slowing down is what scheduled notes a second time
    for (let i = 0; i < 24; i++) {
      vi.advanceTimersByTime(130)
      player.setTempo(i % 2 ? 1 : 0.5)
    }
    vi.advanceTimersByTime(1000)
    expect(struck.length).toBeGreaterThan(5)
    const twice = [...counts(struck.map((e) => e.note))].filter(
      ([, n]) => n > 1,
    )
    expect(twice).toEqual([])
  })

  it('clicks once a beat however often the metronome and tempo change', async () => {
    const player = smplrPlayer('/samples', answer)
    await player.load(long)
    player.setMetronome('beat')
    player.play(0)
    for (let i = 0; i < 20; i++) {
      vi.advanceTimersByTime(130)
      player.setMetronome('off')
      player.setMetronome('beat')
      if (i % 5 === 0) player.setTempo(i % 10 ? 1 : 0.5)
    }
    expect(clicks.length).toBeGreaterThan(1)
    expect([...counts(clicks).values()].every((n) => n === 1)).toBe(true)
    // a beat apart at the slowest tempo here or closer, never doubled
    const gaps = clicks.slice(1).map((t, i) => t - clicks[i]!)
    expect(Math.min(...gaps)).toBeGreaterThan(0.9)
  })

  it('stops clicking when the metronome is off and leaves the notes', async () => {
    const player = smplrPlayer('/samples', answer)
    await player.load(long)
    player.setMetronome('beat')
    player.play(0)
    vi.advanceTimersByTime(1500)
    player.setMetronome('off')
    const [clicked, notes] = [clicks.length, struck.length]
    vi.advanceTimersByTime(2000)
    expect(clicks.length).toBe(clicked)
    expect(struck.length).toBeGreaterThan(notes)
  })

  it.each([
    ['measure', 4],
    ['two', 2],
    ['beat', 1],
    ['half', 0.5],
  ] as const)('clicks on each %s', async (on, apart) => {
    const player = smplrPlayer('/samples', answer)
    await player.load(long)
    player.setMetronome(on)
    player.play(0)
    vi.advanceTimersByTime(8500)
    const times = [...clicks].sort((a, b) => a - b)
    expect(times.length).toBeGreaterThan(1)
    for (const [i, t] of times.slice(1).entries())
      expect(t - times[i]!).toBeCloseTo(apart, 1)
  })

  it('clicks steadily every 2 beats in measures of three', async () => {
    const player = smplrPlayer('/samples', answer)
    await player.load({
      ...long,
      beats: long.beats.map((b, i) => ({ ...b, downbeat: i % 3 === 0 })),
    })
    player.setMetronome('two')
    player.play(0)
    vi.advanceTimersByTime(8500)
    const times = [...clicks].sort((a, b) => a - b)
    expect(times.length).toBeGreaterThan(3)
    for (const [i, t] of times.slice(1).entries())
      expect(t - times[i]!).toBeCloseTo(2, 1)
  })

  it('clicks thirds of a beat in 6/8, and leads a pickup to the first measure', async () => {
    const player = smplrPlayer('/samples', answer)
    const beats = long.beats.map((b, i) => ({
      ...b,
      parts: 3,
      downbeat: i % 4 === 1,
    }))
    await player.load({ ...long, beats })
    player.setMetronome('half')
    player.play(0)
    vi.advanceTimersByTime(2500)
    const times = [...clicks].sort((a, b) => a - b)
    expect(times.length).toBeGreaterThan(5)
    for (const [i, t] of times.slice(1).entries())
      expect(t - times[i]!).toBeCloseTo(1 / 3, 1)
    player.stop()
    clicks.length = 0
    player.setMetronome('two')
    const from = Date.now() / 1000
    player.play(0)
    vi.advanceTimersByTime(2500)
    // the first measure starts on beat 2: no click on the pickup before it
    expect(Math.min(...clicks) - from).toBeGreaterThan(0.9)
  })

  it('keeps six sample requests in flight at a time', async () => {
    const started: string[] = []
    const answers: (() => void)[] = []
    const all = Array.from({ length: 14 }, (_, i) =>
      sampleRequest(
        `A${i}`,
        () => {
          started.push(`A${i}`)
          return new Promise<void>((done) => answers.push(done))
        },
        false,
      ),
    )
    const settle = async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve()
    }
    await settle()
    expect(started).toHaveLength(6)
    answers.shift()!()
    answers.shift()!()
    await settle()
    expect(started).toHaveLength(8)
    while (answers.length) {
      answers.shift()!()
      await settle()
    }
    await Promise.all(all)
    expect(started).toHaveLength(14)
    expect(started[13]).toBe('A13')
  })

  it('strikes a key only once its sample is decoded', async () => {
    const pending: (() => void)[] = []
    const sound = smplrNoteSound('/late', async () => {
      await new Promise<void>((done) => pending.push(done))
      return answer()
    })
    sound.play([60])
    await vi.advanceTimersByTimeAsync(0)
    expect(struck).toEqual([])
    expect(pending).toHaveLength(1)
    pending.shift()!()
    await vi.advanceTimersByTimeAsync(0)
    expect(struck.map((e) => e.note)).toEqual([60])
    // smplr had been given its region when the note started
    expect(struck[0]!.regions).toBe(1)
  })

  it("is ready to play only once the piece's samples are decoded", async () => {
    const pending: (() => void)[] = []
    const player = smplrPlayer('/slow', async () => {
      await new Promise<void>((done) => pending.push(done))
      return answer()
    })
    let ready = false
    void player.load(score).then(() => (ready = true))
    await vi.advanceTimersByTimeAsync(0)
    expect(ready).toBe(false)
    pending.shift()!()
    await vi.advanceTimersByTimeAsync(0)
    expect(ready).toBe(true)
  })

  it('keeps the playhead with headphones that sound late', async () => {
    FakeAudioContext.made = []
    const player = smplrPlayer('/headphones', answer)
    await player.load(long)
    const context = FakeAudioContext.made[0]!
    const after = (latency: number) => {
      context.outputLatency = latency
      player.play(0)
      for (let i = 0; i < 60; i++) {
        vi.advanceTimersByTime(16)
        player.position()
      }
      const at = player.position()
      player.stop()
      return at
    }
    const speakers = after(0)
    expect(speakers - after(0.2)).toBeCloseTo(200, -1)
    // and by as much again as the learner sets
    player.setSoundDelay?.(150)
    expect(speakers - after(0.2)).toBeCloseTo(350, -1)
    // the calibration's clicks count what the system says, not what is set
    clicks.length = 0
    const from = context.currentTime
    const track = player.clickTrack!(800)!
    vi.advanceTimersByTime(2300)
    expect(clicks.slice(0, 3).map((t) => Math.round((t - from) * 1000))).toEqual([500, 1300, 2100])
    expect(track.heardMs()).toBeCloseTo(1600, -1)
    expect(player.reportedDelay!()).toBe(200)
  })

  it('clicks with no score loaded, and fetches no samples for it', () => {
    FakeAudioContext.made = []
    const fetched = vi.fn<(url: string) => Promise<Response>>()
    const player = smplrPlayer('/clicks-alone', fetched)
    expect(player.reportedDelay!()).toBeUndefined()
    const track = player.clickTrack!(800)!
    vi.advanceTimersByTime(1300)
    expect(track.heardMs()).toBeGreaterThan(0)
    expect(player.reportedDelay!()).toBeTypeOf('number')
    expect(fetched).not.toHaveBeenCalled()
  })
})

describe('the samples a screen needs', () => {
  const files = (notes: { pitch: number; velocity: number }[]) =>
    samplesFor(full, notes).map((n) => `${n.replaceAll('#', 's')}.ogg`)

  it('is one MF file for middle C at velocity 89', () => {
    const found = files([{ pitch: 60, velocity: 89 }])
    expect(found).toHaveLength(1)
    expect(layerFiles('MF')).toContain(found[0])
  })

  it('is only MP files for a chord at velocity 76', () => {
    const found = files([60, 64, 67].map((pitch) => ({ pitch, velocity: 76 })))
    expect(found.length).toBeGreaterThan(0)
    for (const f of found) expect(layerFiles('MP')).toContain(f)
  })

  it("is only the drill's range at its velocity", async () => {
    vi.stubGlobal('AudioContext', FakeAudioContext)
    vi.stubGlobal('OfflineAudioContext', FakeAudioContext)
    const urls: string[] = []
    const sounds = drillItems('notes-treble').map((item) =>
      itemPitches('notes-treble', item),
    )
    await smplrNoteSound('/drill', async (url) => {
      urls.push(fileOf(url))
      return answer()
    }).load(sounds)
    vi.unstubAllGlobals()
    // the MF regions that hold one of the drill's notes
    const pitches = sounds.flat()
    const mf = full.groups.find((g) => g.velRange?.[0] === 85)!
    const covering = mf.regions.filter(({ keyRange: [from, to] = [0, 127] }) =>
      pitches.some((p) => p >= from && p <= to),
    )
    expect(covering.length).toBeLessThan(mf.regions.length)
    expect(urls.sort()).toEqual(
      covering.map((r) => `${r.sample.replaceAll('#', 's')}.ogg`).sort(),
    )
  })
})

describe('two pieces loaded one after the other', () => {
  beforeEach(() => {
    struck.length = 0
    vi.useFakeTimers()
    vi.stubGlobal('AudioContext', FakeAudioContext)
    vi.stubGlobal('OfflineAudioContext', FakeAudioContext)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('plays the piece loaded last, though an earlier one is ready after it', async () => {
    const held: (() => void)[] = []
    // its own sample queue, not the one the tests above left full
    vi.resetModules()
    const fresh = await import('../src/player')
    const player = fresh.smplrPlayer('/late', async (url) => {
      // only the first piece's one sample is slow
      if (fileOf(url).includes('C6'))
        await new Promise<void>((r) => held.push(r))
      return answer()
    })
    const slow = player.load({
      ...score,
      notes: [{ ...score.notes[0]!, pitch: 84 }],
    })
    await player.load(score)
    held.forEach((go) => go())
    await slow
    player.play(0)
    vi.advanceTimersByTime(300)
    expect(struck.map((s) => s.note)).toEqual([60])
  })
})
