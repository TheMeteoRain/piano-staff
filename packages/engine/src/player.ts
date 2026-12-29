import {
  Instrument,
  pianoToPreset,
  Sequencer,
  type SequencerInstrument,
  type SequencerNote,
  type SmplrPreset,
} from 'smplr'
import type {
  Beat,
  Metronome,
  LoopRange,
  NoteSound,
  Part,
  PlaybackScore,
  Player,
} from '@piano-staff/core'
import { sampleFile } from './samples'

// The sequencer runs at a fixed 60 bpm, so a quarter note is one second and a
// tick is 1000 / 480 ms of score time; tempo changes scale the bpm.
const PPQ = 480
const BASE_BPM = 60
const toTicks = (ms: number) => Math.round((ms / 1000) * PPQ)
const toMs = (ticks: number) => (ticks / PPQ) * 1000
const PARTS: Part[] = ['rh', 'lh', 'other']

// 30 ms of white noise per audio context, the body of every click
const CLICK_S = 0.03
const noises = new WeakMap<BaseAudioContext, AudioBuffer>()
function clickNoise(context: BaseAudioContext) {
  let noise = noises.get(context)
  if (noise) return noise
  const length = Math.ceil(context.sampleRate * CLICK_S)
  noise = context.createBuffer(1, length, context.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
  noises.set(context, noise)
  return noise
}

/** A short unpitched tick of filtered noise, so it sits under the music
 * instead of sounding like a note; the downbeat is brighter and louder. */
const CLICKS: string[] & Exclude<Metronome, 'off'>[] = [
  'measure',
  'two',
  'beat',
  'half',
]

/** When each metronome choice clicks, and on what. */
function clicksOf(beats: Beat[]) {
  const click = (b: Beat) => ({
    note: b.downbeat ? 'downbeat' : 'beat',
    ms: b.timeMs,
  })
  // every other beat, from the first of a measure with an even number of
  // them; measures of three go on alternating, so the clicks stay steady. A
  // pickup's beats lead to the first measure's
  let k =
    Math.max(
      0,
      beats.findIndex((b) => b.downbeat),
    ) % 2
  const two = beats.filter((b, i) => {
    if (b.downbeat) {
      const next = beats.findIndex((other, j) => j > i && other.downbeat)
      if (((next < 0 ? beats.length : next) - i) % 2 === 0) k = 0
    }
    return k++ % 2 === 0
  })
  const halves = beats.slice(1).flatMap((next, i) => {
    const { timeMs, parts = 2 } = beats[i]!
    return Array.from({ length: parts - 1 }, (_, n) => ({
      note: 'half',
      ms: timeMs + ((next.timeMs - timeMs) * (n + 1)) / parts,
    }))
  })
  return {
    measure: beats.filter((b) => b.downbeat).map(click),
    two: two.map(click),
    beat: beats.map(click),
    half: [...beats.map(click), ...halves].sort((a, b) => a.ms - b.ms),
  }
}

function clickInstrument(
  context: AudioContext,
  destination: AudioNode = context.destination,
) {
  return {
    start({
      note,
      time = context.currentTime,
    }: {
      note: string | number
      time?: number
    }) {
      const accent = note === 'downbeat'
      const source = context.createBufferSource()
      source.buffer = clickNoise(context)
      const band = context.createBiquadFilter()
      band.type = 'bandpass'
      band.frequency.value = accent ? 3200 : 2200
      const gain = context.createGain()
      gain.gain.setValueAtTime(accent ? 1.6 : note === 'half' ? 0.4 : 1, time)
      gain.gain.exponentialRampToValueAtTime(0.0001, time + CLICK_S)
      source.connect(band).connect(gain).connect(destination)
      source.start(time)
    },
  }
}

/** The instrument, starting each note of a sequencer run at most once per
 * pass: smplr's Sequencer, when its tempo changes, times the new tempo from
 * now while it has already scheduled up to 200 ms ahead, and slower it
 * schedules those notes again. A loop going back starts a new pass. Notes
 * `past` the playback's end stay silent: the Sequencer looks 200 ms ahead
 * across it. */
function oncePerPass(
  instrument: SequencerInstrument,
  started: Set<unknown>,
  past: (noteId: unknown) => boolean,
): SequencerInstrument {
  return {
    start(e) {
      if (started.has(e.noteId) || past(e.noteId)) return
      started.add(e.noteId)
      return instrument.start(e)
    },
  }
}

// Sample requests share one queue across the app (the player, the note
// sounds and the web app's cache warm-up), at most as many in flight as
// HTTP/1.1 opens to one host. Starting every request at once holds a phone's
// main thread and starves the browser process, so a font lookup in a layout
// waits 200-400 ms; a few at a time finish no later. What the current screen
// needs goes first; background requests start nothing new while a screen is
// still fetching or decoding what it needs.
const SAMPLE_REQUESTS = 6
type Waiting = { key: string; go: () => void }
const waiting: [urgent: Waiting[], background: Waiting[]] = [[], []]
let active = 0
let screenLoads = 0
function pump() {
  while (active < SAMPLE_REQUESTS) {
    const next =
      waiting[0].shift() ?? (screenLoads ? undefined : waiting[1].shift())
    if (!next) return
    active++
    next.go()
  }
}
/** Runs `start` (a sample's request, keyed by its URL) in the shared queue:
 * `urgent` for what the screen needs now, otherwise in the background. */
export async function sampleRequest<T>(
  key: string,
  start: () => Promise<T>,
  urgent: boolean,
): Promise<T> {
  await new Promise<void>((go) => {
    waiting[urgent ? 0 : 1].push({ key, go })
    pump()
  })
  try {
    return await start()
  } finally {
    active--
    pump()
  }
}
// moves a background request still waiting to the front
function hurry(key: string) {
  const at = waiting[1].findIndex((w) => w.key === key)
  if (at >= 0) waiting[0].push(...waiting[1].splice(at, 1))
  pump()
}

/** A note as the piano is asked to strike it; smplr's default velocity is
 * 100. */
export type Strike = { pitch: number; velocity?: number }

/** The Splendid Grand Piano sample names that sound these notes: each layer
 * covers a velocity range, each sample a key range around its own pitch. */
export function samplesFor(preset: SmplrPreset, notes: Strike[]): string[] {
  const names = new Set<string>()
  for (const { pitch, velocity = 100 } of notes)
    for (const { velRange: [low, high] = [0, 127], regions } of preset.groups)
      if (velocity >= low && velocity <= high)
        for (const { keyRange: [from, to] = [0, 127], sample } of regions)
          if (pitch >= from && pitch <= to) names.add(sample)
  return [...names]
}

/** Who asks the piano for samples: the score playing, or single notes. */
type PianoUser = 'score' | 'notes'

// One audio context and piano per sample folder, shared by the player and
// the note sounds, so each sample loads once. The piano plays only the
// samples decoded so far, those the screen needs; a note with no decoded
// sample stays silent, never stands in with another key's or layer's sample.
const pianos = new Map<string, ReturnType<typeof makePiano>>()
function sharedPiano(
  sampleUrl: string,
  load: (url: string) => Promise<Response>,
) {
  let shared = pianos.get(sampleUrl)
  if (!shared) pianos.set(sampleUrl, (shared = makePiano(sampleUrl, load)))
  return shared
}
function makePiano(
  sampleUrl: string,
  load: (url: string) => Promise<Response>,
) {
  let commit!: (
    preset: SmplrPreset,
    buffers: Map<string, AudioBuffer>,
  ) => Promise<void>
  const open = () => {
    const context = new AudioContext()
    const piano = Instrument<object>((_context, _options, smplr) => {
      commit = (preset, buffers) =>
        smplr.loadInstrument(preset, { buffers, notesToLoad: undefined })
    })(context)
    return { context, piano }
  }
  let output = open()
  // decodes without the speakers, so also while Safari has stopped them
  const decoder = new OfflineAudioContext(1, 1, output.context.sampleRate)
  // SplendidGrandPiano's own preset and defaults
  const full = pianoToPreset({
    baseUrl: sampleUrl,
    formats: ['ogg'],
    detune: 0,
    decayTime: 0.5,
  })
  const buffers = new Map<string, AudioBuffer>()
  const files = new Map<string, Promise<void>>()
  const file = (name: string) => {
    const url = `${sampleUrl}/${encodeURIComponent(sampleFile(name))}`
    let loading = files.get(name)
    if (loading) {
      hurry(url)
      return loading
    }
    loading = sampleRequest(
      url,
      async () => {
        const response = await load(url)
        if (!response.ok) throw new Error(`${response.status} ${url}`)
        return response.arrayBuffer()
      },
      true,
    )
      .then((data) => decoder.decodeAudioData(data))
      .then((buffer) => void buffers.set(name, buffer))
      .catch((error: unknown) => {
        // the key stays silent; a later request tries again
        console.warn('Could not load a piano sample', error)
        files.delete(name)
      })
    files.set(name, loading)
    return loading
  }
  // hands smplr the decoded samples' regions, swapping them in at once;
  // notes already sounding ring on. smplr keeps only its latest call, so
  // waiting means waiting for whichever call is the latest.
  const playable = new Set<string>()
  let latest = Promise.resolve()
  const refresh = () => {
    for (const name of buffers.keys()) playable.add(name)
    latest = commit(
      {
        ...full,
        groups: full.groups.map((group) => ({
          ...group,
          regions: group.regions.filter((r) => playable.has(r.sample)),
        })),
      },
      buffers,
    )
  }
  const settled = async () => {
    let current
    do await (current = latest)
    while (current !== latest)
  }
  /** Whether the piano can play every sample these notes need. */
  const has = (notes: Strike[]) =>
    samplesFor(full, notes).every((name) => playable.has(name))
  // the samples each user of the piano has asked for; the others are let go,
  // as the whole piano decoded takes half a gigabyte
  const wanted = new Map<PianoUser, Set<string>>()
  const letGo = () => {
    const before = buffers.size
    const keep = new Set([...wanted.values()].flatMap((names) => [...names]))
    for (const name of buffers.keys())
      if (!keep.has(name)) {
        buffers.delete(name)
        files.delete(name)
        playable.delete(name)
      }
    return buffers.size < before
  }
  /** Loads what these notes need, in place of what this user of the piano
   * asked for before, or with `more` beside it. */
  const need = async (user: PianoUser, notes: Strike[], more = false) => {
    const all = samplesFor(full, notes)
    const before = more ? (wanted.get(user) ?? []) : []
    wanted.set(user, new Set([...before, ...all]))
    // smplr holds on to them until it is handed the rest
    if (letGo()) refresh()
    const names = all.filter((n) => !playable.has(n))
    if (names.length) {
      screenLoads++
      try {
        await Promise.all(names.map((name) => file(name)))
      } finally {
        screenLoads--
        pump()
      }
      refresh()
    }
    await settled()
  }
  // where the clock stood at the last wake, once it has started
  let last: { time: number; at: number } | undefined
  /** The context and piano to play on, started; call it from a user gesture.
   * After a long time in the background Safari can stop a context for good:
   * resume() does nothing. One that ran and stands still is replaced. */
  const wake = () => {
    const { context } = output
    const now = performance.now()
    const stopped = context.currentTime > 0 && context.state !== 'running'
    const stuck =
      last && now - last.at > 1000 && context.currentTime === last.time
    if (stopped || stuck) {
      void context.close().catch(() => {})
      output = open()
      if (playable.size) refresh()
    }
    void output.context.resume()
    last = { time: output.context.currentTime, at: now }
    return output
  }
  return { output: () => output, wake, has, need }
}

/**
 * Player on Web Audio with smplr's Splendid Grand Piano. `sampleUrl` is where
 * the app serves the sample folder; sample files are named with "s" for "#".
 * `load` fetches a sample.
 */
export function smplrPlayer(
  sampleUrl: string,
  load: (url: string) => Promise<Response> = (url) => fetch(url),
): Player {
  let shared: ReturnType<typeof sharedPiano> | undefined
  let context: AudioContext | undefined
  let seq: ReturnType<typeof Sequencer> | undefined
  // builds the loaded piece's sequencer for a new run
  let fresh = () => {}
  // where play() starts when the sequencer is not running
  let pausedAt = 0
  // the load asked for last: an earlier one still fetching its samples
  // leaves the player to it
  let loads = 0
  let tempo = 1
  let loop: LoopRange | null = null
  // the piece's own end, in ticks: the sequencer ends playback at its loop
  // end even with looping off, so that is put back when not looping
  let pieceEnd = 0
  // the loop the sequencer goes back at, when playback started before its end
  let looping: LoopRange | null = null
  // where, in ticks, playback stops at the end of a loop played once
  let stopAt = Infinity
  let metronome: Metronome = 'off'
  let appSound = true
  let soundDelayMs = 0
  // the smoothed clock (see smoothMs)
  let anchorMs = 0
  let anchorAt = 0
  let lastAudioMs = -1
  let anchored = false
  let shown = 0
  const muted = new Set<string>()
  // the lead-in's clicks, through their own gain so the metronome switch
  // mutes them and dropping it silences the ones still to come
  let counting: GainNode | undefined
  const dropCountIn = () => {
    counting?.disconnect()
    counting = undefined
  }

  /** Starts the sound; the sequencer goes on to a new context if it had to
   * be replaced. */
  const wake = () => {
    if (!seq || shared!.wake().context === context) return
    seq.stop()
    latency = undefined
    fresh()
  }

  const ticksNow = () => {
    if (!seq) return toTicks(pausedAt)
    const [bar, beat, tick] = seq.position.split(':').map(Number)
    return ((bar! - 1) * 4 + (beat! - 1)) * PPQ + tick!
  }
  // The audio clock moves in steps of the output buffer (about 90 ms in an
  // Android WebView), so a playhead drawn from it stutters. The position
  // runs instead on performance.now() at the tempo, from an anchor taken
  // when the audio clock first moves after play or a seek (the audio starts
  // a little after play() returns) and pulled gently towards each new
  // reading after that; a jump (a loop going back, a repeat) moves the
  // anchor at once. It never steps back otherwise, so the playhead moves
  // smoothly every frame, in time with what is heard (heardMs).
  const SNAP_MS = 250
  const PULL = 0.15
  const reanchor = (ms: number) => {
    shown = ms
    anchored = false
    lastAtMs = -1
    jumped = false
    lastAudioMs = heardMs()
  }
  // How long sound takes from Web Audio to the speaker, in seconds. The
  // output timestamp measures it (the audio time being heard against the
  // audio time being scheduled); each reading is rough, so it is averaged
  // over about a second. Safari's leaves out the speaker's or headphones' own
  // delay (long over Bluetooth), which the context's figure has: the longer of
  // the two counts, and the context's alone without a timestamp.
  let latency: number | undefined
  const outputLatency = () => {
    if (!context) return 0
    const stamp = context.getOutputTimestamp?.()
    const reported = (context.outputLatency || 0) + context.baseLatency
    if (!stamp?.contextTime || !stamp.performanceTime) return reported
    const heard =
      stamp.contextTime + (performance.now() - stamp.performanceTime) / 1000
    const measured = context.currentTime - heard
    if (measured < 0 || measured > 1)
      return Math.max(latency ?? 0, reported)
    latency =
      latency === undefined ? measured : latency + (measured - latency) * 0.02
    return Math.max(latency, reported)
  }
  // what is heard now: the sequencer's time less the output's latency. Just
  // after the sequencer jumps back to a loop's start, what is heard is still
  // the loop's end; playback that only entered the loop from before it is
  // not a jump.
  let lastAtMs = -1
  let jumped = false
  const heardMs = () => {
    const at = toMs(ticksNow())
    if (lastAtMs >= 0 && at < lastAtMs) jumped = true
    lastAtMs = at
    const heard = at - (outputLatency() * 1000 + soundDelayMs) * tempo
    if (jumped && looping && heard < looping.startMs && at >= looping.startMs)
      return heard + (looping.endMs - looping.startMs)
    jumped = false
    return heard
  }
  const smoothMs = () => {
    const audioMs = heardMs()
    const now = performance.now()
    const moved = audioMs !== lastAudioMs
    lastAudioMs = audioMs
    if (!anchored) {
      // the music has not started yet: stay where it starts
      if (!moved || audioMs < shown) return shown
      anchored = true
      anchorMs = audioMs
      anchorAt = now
      return (shown = audioMs)
    }
    let ms = anchorMs + (now - anchorAt) * tempo
    if (moved) {
      const error = audioMs - ms
      if (Math.abs(error) > SNAP_MS) {
        anchorMs = audioMs
        anchorAt = now
        return (shown = audioMs)
      }
      anchorMs += error * PULL
      ms += error * PULL
    }
    // the clock runs on at the loop's end before the audio's jump back is
    // heard; it goes back with it, never into the bar after the loop
    if (looping && ms >= looping.endMs) {
      ms = looping.startMs + (ms - looping.endMs)
      anchorMs = ms
      anchorAt = now
      return (shown = ms)
    }
    return (shown = Math.max(shown, ms))
  }
  // the sequencer loops only for playback from before the loop's end; from
  // after it, playback goes on to the end of the piece
  const armLoop = (fromMs: number) => {
    if (!seq) return
    const on = loop !== null && fromMs < loop.endMs
    const once = on && !!loop!.once
    looping = on && !once ? loop : null
    stopAt = once ? toTicks(loop!.endMs) : Infinity
    seq.loop = on && !once
    seq.loopStart = on ? toTicks(loop!.startMs) : 0
    seq.loopEnd = on ? toTicks(loop!.endMs) : pieceEnd
  }
  // what is scheduled already rings on, as it would after a seamless seek
  const restartAt = (timeMs: number) => {
    seq!.pause()
    fresh()
    armLoop(timeMs)
    seq!.start(toTicks(timeMs))
    reanchor(timeMs)
  }
  const setLoop = (range: LoopRange | null) => {
    loop = range
    if (!seq) return
    const playing = seq.state === 'playing'
    const at = playing ? smoothMs() : pausedAt
    // near a stop the sequencer has already set the timer that ends its run
    if (playing && stopAt < Infinity) restartAt(at)
    else armLoop(at)
  }
  const applyMutes = () => {
    const off = (id: string) =>
      CLICKS.includes(id) ? id !== metronome : !appSound || muted.has(id)
    for (const id of [...PARTS, ...CLICKS]) {
      if (off(id)) seq?.muteTrack(id)
      else seq?.unmuteTrack(id)
    }
  }

  return {
    async load(score: PlaybackScore) {
      const mine = ++loads
      shared = sharedPiano(sampleUrl, load)
      // ready once every sample the piece strikes is decoded
      await shared.need('score', score.notes)
      if (mine !== loads) return
      seq?.stop()
      // smplr's Sequencer times the piece's end with a timer that stopping,
      // pausing or seeking never clears, so each run gets its own sequencer
      // and a stale timer only stops the run it belonged to
      const { output } = shared
      fresh = () => {
        const { context: ctx, piano: instrument } = output()
        context = ctx
        const s = Sequencer(ctx, { bpm: BASE_BPM * tempo, ppq: PPQ })
        const passes: Set<unknown>[] = []
        // a note without an id goes by its place in its track
        const track = (sound: SequencerInstrument, notes: { at: number }[]) => {
          const started = new Set<unknown>()
          passes.push(started)
          return oncePerPass(
            sound,
            started,
            (id) => notes[id as number]!.at >= stopAt,
          )
        }
        s.on('loop', () => passes.forEach((started) => started.clear()))
        for (const part of PARTS) {
          const notes: (SequencerNote & { at: number })[] = score.notes
            .filter((n) => n.part === part)
            .map((n) => ({
              note: n.pitch,
              at: toTicks(n.timeMs),
              duration: Math.max(1, toTicks(n.durationMs)),
              velocity: n.velocity,
            }))
          s.addTrack(track(instrument, notes), notes, { id: part })
        }
        const clicks = clicksOf(score.beats)
        for (const id of CLICKS) {
          const notes = clicks[id].map(({ note, ms }) => ({
            note,
            at: toTicks(ms),
          }))
          s.addTrack(track(clickInstrument(ctx), notes), notes, { id })
        }
        pieceEnd = s.loopEnd
        s.on('end', () => {
          if (seq === s) pausedAt = 0
        })
        seq = s
        applyMutes()
      }
      fresh()
      setLoop(loop)
      pausedAt = 0
    },
    play(fromMs?: number) {
      if (!seq) return
      wake()
      dropCountIn()
      if (fromMs !== undefined) pausedAt = fromMs
      if (seq.state === 'paused') seq.stop()
      if (seq.state !== 'playing') fresh()
      armLoop(pausedAt)
      seq.start(toTicks(pausedAt))
      reanchor(pausedAt)
    },
    pause() {
      dropCountIn()
      if (seq?.state !== 'playing') return
      // go on later from what was heard last
      pausedAt = smoothMs()
      seq.pause()
    },
    stop() {
      dropCountIn()
      seq?.stop()
      pausedAt = 0
    },
    seek(timeMs: number) {
      dropCountIn()
      pausedAt = timeMs
      if (seq?.state === 'playing') return restartAt(timeMs)
      armLoop(timeMs)
      if (seq?.state === 'paused') seq.stop()
      reanchor(timeMs)
    },
    setTempo(factor: number) {
      // the clock goes on from here at the new tempo
      if (seq?.state === 'playing') {
        anchorMs = smoothMs()
        anchorAt = performance.now()
      }
      tempo = factor
      if (seq) seq.bpm = BASE_BPM * factor
    },
    setLoop,
    setMuted(part: Part, on: boolean) {
      if (on) muted.add(part)
      else muted.delete(part)
      applyMutes()
    },
    setMetronome(clicks: Metronome) {
      metronome = clicks
      applyMutes()
      if (counting) counting.gain.value = clicks === 'off' ? 0 : 1
    },
    countIn(beats: number, beatMs: number, sinceMs = 0) {
      wake()
      if (!context) return
      dropCountIn()
      counting = context.createGain()
      counting.gain.value = metronome === 'off' ? 0 : 1
      counting.connect(context.destination)
      const click = clickInstrument(context, counting)
      for (let i = 0; i < beats; i++)
        if (i * beatMs >= sinceMs)
          click.start({
            note: i === 0 ? 'downbeat' : 'beat',
            time: context.currentTime + (i * beatMs - sinceMs) / 1000,
          })
    },
    setAppSound(on: boolean) {
      appSound = on
      applyMutes()
    },
    reportedDelay: () => context && outputLatency() * 1000,
    clickTrack(beatMs: number) {
      wake()
      // with no score loaded (Settings): the click needs no samples
      if (!seq)
        context = (shared ??= sharedPiano(sampleUrl, load)).wake().context
      const on = context!
      const gain = on.createGain()
      gain.connect(on.destination)
      const click = clickInstrument(on, gain)
      const first = on.currentTime + 0.5
      // four minutes at the calibration's pace
      for (let i = 0; i < 300; i++)
        click.start({ note: 'beat', time: first + (i * beatMs) / 1000 })
      return {
        heardMs: () => (on.currentTime - outputLatency() - first) * 1000,
        stop: () => gain.disconnect(),
      }
    },
    setSoundDelay(ms: number) {
      soundDelayMs = ms
    },
    position() {
      if (seq?.state !== 'playing') return pausedAt
      // the clock may run on until the stop at a loop's end is noticed
      return stopAt < Infinity
        ? Math.min(smoothMs(), toMs(stopAt) - 1)
        : smoothMs()
    },
    playing() {
      return seq?.state === 'playing'
    },
  }
}

/**
 * Note sounds on the player's piano (the same samples, loaded once): a
 * struck note rings for at most 1.8 s, a chord a little softer so it stays
 * clear. The first play must follow a user gesture, which lets the browser
 * start the audio.
 */
export function smplrNoteSound(
  sampleUrl: string,
  load: (url: string) => Promise<Response> = (url) => fetch(url),
): NoteSound {
  const velocity = (pitches: number[]) => (pitches.length > 1 ? 76 : 89)
  const strikes = (pitches: number[]) =>
    pitches.map((pitch) => ({ pitch, velocity: velocity(pitches) }))
  // without a list, a single note or a chord on any key
  const anyKey = Array.from({ length: 88 }, (_, i) => [
    { pitch: 21 + i, velocity: 89 },
    { pitch: 21 + i, velocity: 76 },
  ]).flat()
  return {
    load: (sounds) =>
      sharedPiano(sampleUrl, load).need('notes', sounds?.flatMap(strikes) ?? anyKey),
    play(pitches) {
      const { output, wake, has, need } = sharedPiano(sampleUrl, load)
      const before = output().context
      const { context } = wake()
      const strike = () => {
        for (const note of pitches)
          output().piano.start({
            note,
            velocity: velocity(pitches),
            duration: 1.8,
          })
      }
      // a piano on a new context is handed its samples first
      if (context === before && has(strikes(pitches))) strike()
      else void need('notes', strikes(pitches), true).then(strike)
    },
  }
}
