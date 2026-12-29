import { onBeforeUnmount, reactive, ref, shallowRef, watch } from 'vue'
import {
  barAt,
  initialPracticeState,
  isKept,
  LEVELS,
  loopWithin,
  practice,
  practiceDevice,
  practiceRecord,
  type LoadedScore,
  type LoopBars,
  type Piece,
  type Practice,
  type PracticeRecord,
  type SharedPiece,
  type SharedVersion,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { whenHidden } from '@/shared/lib/app-hidden'
import { pieceFile } from '@piano-staff/core/score-edit'

export type SessionStatus = 'loading' | 'ready' | 'missing' | 'failed'

/** how often the practice record is saved while it plays */
const SAVE_MS = 15_000

/**
 * A piece opened for practice: its score loaded for engraving and playback
 * (without the empty measures at its end),
 * the practice state (core, practice.ts) kept reactive and following the
 * player's clock every frame, the screen kept awake while it plays, and the
 * piece's practice record saved every few seconds of playing, whenever
 * playback pauses and when the screen closes, once the learner has played in this visit, with the time
 * playback played (waiting for the learner in wait mode included, the
 * lead-in measures not). A score of Shared that isn't in the
 * Library opens the same way (openShared) and saves nothing until it is
 * added (keepAs), which then keeps this visit.
 */
/** `openedFrom` is the id of the collection the piece was opened from. */
export function usePracticeSession(openedFrom?: string) {
  const {
    scores,
    notation,
    player,
    practice: records,
    keepAwake,
    preferences,
    exporter,
    shared,
    countUsage,
  } = useAdapters()
  const status = ref<SessionStatus>('loading')
  const piece = shallowRef<Piece>()
  /** the score of Shared that is open, while it isn't in the Library */
  const guest = shallowRef<{ piece: SharedPiece; version: SharedVersion }>()
  const score = shallowRef<LoadedScore>()
  const soundDelayMs = () => preferences.get('soundDelayMs')
  const session = shallowRef<Practice>()
  const audioReady = ref(false)
  /** the loop the learner used last time, from the practice record */
  const lastLoop = shallowRef<LoopBars>()
  const state = reactive({
    ...initialPracticeState(),
    appSound: preferences.get('appSound'),
  })
  let record: PracticeRecord | undefined
  /** one save after another, as each adds to the one before */
  let saves: Promise<void> = Promise.resolve()
  let played = false
  // when the piece last started playing or the time was last counted, while
  // it plays (not during the lead-in)
  let playingSince: number | undefined
  const counting = () => state.playing && state.leadInMs === 0
  // it is counted at every save, so a longer stretch is a computer that slept
  const elapsed = (now: number) =>
    playingSince === undefined ? 0 : Math.min(now - playingSince, 2 * SAVE_MS)
  // the time played and not saved yet: before a lead-in, or before the piece
  // was in the Library
  let unsavedMs = 0
  let closed = false

  /** Opens the piece; the piano's samples load once `sheetShown` settles. */
  async function open(pieceId: string, sheetShown: Promise<void> = Promise.resolve()) {
    try {
      const found = await scores.get(pieceId)
      const file =
        found &&
        (await pieceFile(found, { scores, exporter }, { played: true }))
      if (!found || !file) {
        status.value = 'missing'
        return
      }
      piece.value = found
      record = await records.get(pieceId)
      await start(file, sheetShown)
    } catch (error) {
      console.warn('Could not open the piece for practice', error)
      status.value = 'failed'
    }
  }

  /** Opens a score of Shared by its id, as `open` opens a piece. */
  async function openShared(id: string, sheetShown: Promise<void> = Promise.resolve()) {
    try {
      const found = (await shared.pieces()).find((p) => p.versions.some((v) => v.id === id))
      const version = found?.versions.find((v) => v.id === id)
      if (!found || !version) {
        status.value = 'missing'
        return
      }
      guest.value = { piece: found, version }
      const file = await pieceFile(
        { id, scoreHash: id, edits: 0 },
        { scores: { file: () => shared.file(version), patches: async () => [] }, exporter },
        { played: true },
      )
      await start(file!, sheetShown)
      countUsage('shared-opened', LEVELS[version.level])
    } catch (error) {
      console.warn('Could not open a score from Shared', error)
      status.value = 'failed'
    }
  }

  /** The open score of Shared is this piece from now on; without one (its
   * adding was undone), it is only looked at again. */
  async function keepAs(added: Piece | undefined) {
    piece.value = added
    record = undefined
    if (added) await save()
  }

  async function start(file: ArrayBuffer, sheetShown: Promise<void>) {
    const loaded = await notation.load(file)
    lastLoop.value = loopWithin(record?.loop, loaded.playback.measures.length)
    // resume where the learner stopped, unless that was the very end
    if (record && record.positionMs < loaded.playback.durationMs)
      state.positionMs = record.positionMs
    score.value = loaded
    session.value = practice(player, loaded.playback, state, undefined, { soundDelayMs })
    session.value.setTempo(record?.tempo ?? 1)
    session.value.setHands(record?.hands ?? 'both')
    status.value = 'ready'
    countUsage('score-opened')
    await sheetShown
    if (closed) return
    await player.load(loaded.playback)
    if (closed) return
    session.value.apply()
    audioReady.value = true
  }

  /** The open piece as corrected or updated (its details, and with
   * `scoreChanged` its score), kept at the measure it is on. */
  async function correct(corrected: Piece, scoreChanged: boolean) {
    piece.value = corrected
    if (!scoreChanged || !score.value) return
    session.value?.pause()
    await save()
    const at = barAt(score.value.playback.measures, state.positionMs).index
    audioReady.value = false
    try {
      const file = await pieceFile(corrected, { scores, exporter }, { played: true })
      const loaded = await notation.load(file!)
      if (closed) return
      const { measures } = loaded.playback
      state.loop = loopWithin(state.loop, measures.length) ?? null
      state.positionMs = measures[Math.min(at, measures.length) - 1]?.startMs ?? 0
      score.value = loaded
      session.value = practice(player, loaded.playback, state, undefined, { soundDelayMs })
      await player.load(loaded.playback)
      if (closed) return
      session.value.apply()
      audioReady.value = true
    } catch (error) {
      console.warn('Could not open the corrected score', error)
      status.value = 'failed'
    }
  }

  async function save() {
    if (!played || !score.value) return
    const now = Date.now()
    const playedMs = unsavedMs + elapsed(now)
    playingSince = counting() ? now : undefined
    unsavedMs = piece.value ? 0 : playedMs
    if (!piece.value) return
    const { id } = piece.value
    const { playback } = score.value
    const at = {
      positionMs: state.positionMs,
      loop: state.loop && { ...state.loop },
      tempo: state.tempo,
      hands: state.hands,
    }
    // nothing played or moved: another device's place stays
    if (record && playedMs === 0 && isKept(record, at)) return
    const done = saves.then(async () => {
      record = practiceRecord(
        id,
        playback,
        at,
        // as it is now: a sync may have brought time from another device
        await records.get(id),
        new Date(now),
        playedMs,
        openedFrom,
        practiceDevice(preferences),
      )
      await records.save(record)
    })
    saves = done.catch(() => {})
    await done
  }

  watch(
    () => state.playing,
    (playing) => {
      if (playing) {
        played = true
        keepAwake.hold()
      } else {
        keepAwake.release()
        void save()
      }
    },
  )
  watch(counting, (on) => {
    if (on) playingSince = Date.now()
    // a lead-in while playing: the time so far is counted, and saved with the
    // next pause, as a loop may have one every few seconds
    else if (state.playing && playingSince !== undefined) {
      unsavedMs += elapsed(Date.now())
      playingSince = undefined
    }
  })
  watch(
    () => state.loop,
    () => void save(),
  )
  watch(
    () => state.appSound,
    (on) => preferences.set('appSound', on),
  )

  // the session follows the player's clock every frame while it plays
  let frame = 0
  const tick = () => {
    session.value?.tick()
    frame = state.playing ? requestAnimationFrame(tick) : 0
  }
  watch(
    () => state.playing,
    (playing) => {
      if (playing && !frame) frame = requestAnimationFrame(tick)
    },
    { immediate: true },
  )
  player.setSoundDelay?.(soundDelayMs())
  const unwatchDelay = preferences.watch('soundDelayMs', (ms) =>
    player.setSoundDelay?.(ms),
  )
  // a reload or a closed tab ends the page before it can save
  const saving = setInterval(() => state.playing && void save(), SAVE_MS)
  // music nobody sees the score of stops where it is
  whenHidden(() => {
    if (state.playing) session.value?.pause()
    void save()
  })

  onBeforeUnmount(() => {
    closed = true
    cancelAnimationFrame(frame)
    clearInterval(saving)
    unwatchDelay()
    if (state.playing) session.value?.pause()
    player.stop()
    keepAwake.release()
    void save()
  })

  return {
    status, piece, guest, score, session, state, audioReady, lastLoop,
    open, openShared, keepAs, correct, save,
  }
}
