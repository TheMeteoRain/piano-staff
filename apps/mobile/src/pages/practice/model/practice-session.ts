import { onUnmounted, reactive, ref, shallowRef, watch } from 'nativescript-vue'
import {
  barAt,
  guestOf,
  guestPiece,
  handsFaded,
  initialPracticeState,
  isKept,
  loopWithin,
  scoresOf,
  practice,
  practiceDevice,
  practiceRecord,
  type LoadedScore,
  type LoopBars,
  type Piece,
  type Practice,
  type PracticeRecord,
  type SharedScore,
  type SheetGesture,
  type SurfaceOptions,
} from '@piano-staff/core'
import { Application } from '@nativescript/core'
import { useAdapters } from '@/shared/adapters'
import { scoreFile } from '@/shared/lib/score-file'

export type SessionStatus = 'loading' | 'ready' | 'missing' | 'failed'

// the app's own state follows the player this often; the playhead on the
// page moves every frame inside the score WebView
const TICK_MS = 50
// wait mode stops this long before a note: a tick can come late, and the
// pause takes a moment to reach the player in the WebView
const WAIT_LEAD_MS = 120

/**
 * A piece opened for practice on the phone, with its saved corrections and
 * without the empty measures at its end: engraved, drawn and played in
 * the page's score WebView (a ScoreSurface), the practice state (core,
 * practice.ts) following the surface's player, the loop, the hand that isn't
 * the learner's and the notes wait mode waits for drawn on the page, the screen kept awake while it plays, and the piece's
 * practice record saved whenever playback pauses, when the app leaves the screen and when the page closes,
 * once the learner has played in this visit, with the time playback played
 * (the falling view's lead-in measure not). A score of Shared (`guest`) is
 * practised the same; nothing is saved until it is in the Library (keepAs).
 */
/** `openedFrom` is the id of the collection the piece was opened from. */
export function usePracticeSession(openedFrom?: string) {
  const {
    scores,
    shared,
    exporter,
    preferences,
    practice: records,
    keepAwake,
    scoreSurface,
  } = useAdapters()
  const surface = scoreSurface()
  const status = ref<SessionStatus>('loading')
  const piece = shallowRef<Piece>()
  /** the open score of Shared */
  const guest = shallowRef<SharedScore>()
  const score = shallowRef<LoadedScore>()
  const session = shallowRef<Practice>()
  const audioReady = ref(false)
  const lastLoop = shallowRef<LoopBars>()
  const state = reactive({
    ...initialPracticeState(),
    appSound: preferences.get('appSound'),
  })
  // when play was tapped, for the log line measuring play to the playhead
  let playTapped = 0
  const opened = Date.now()
  let record: PracticeRecord | undefined
  /** one save after another, as each adds to the one before */
  let saves: Promise<void> = Promise.resolve()
  let played = false
  let closed = false
  // when the piece last started playing or the time was last counted, while
  // it plays (not during the lead-in)
  let playingSince: number | undefined
  // the time played and not saved yet: before a lead-in, or before the score
  // was in the Library
  let unsavedMs = 0
  const counting = () => state.playing && state.leadInMs === 0

  async function open(pieceId: string, options: SurfaceOptions) {
    try {
      const id = guestOf(pieceId)
      if (id) guest.value = scoresOf(await shared.pieces()).get(id)
      const found = guest.value
        ? guestPiece(guest.value)
        : await scores.get(pieceId)
      const file =
        found &&
        (await scoreFile(found, { scores, shared, exporter }, { played: true }))
      if (!found || !file) {
        status.value = 'missing'
        return
      }
      piece.value = found
      record = await records.get(pieceId)
      const loaded = await surface.open(file, options)
      lastLoop.value = loopWithin(record?.loop, loaded.playback.measures.length)
      console.log(`[practice] first page ${Date.now() - opened} ms`)
      if (record && record.positionMs < loaded.playback.durationMs)
        state.positionMs = record.positionMs
      score.value = loaded
      start(loaded)
      session.value!.setTempo(record?.tempo ?? 1)
      session.value!.setHands(record?.hands ?? 'both')
      status.value = 'ready'
      if (closed) return
      await surface.player.load(loaded.playback)
      if (closed) return
      session.value!.apply()
      audioReady.value = true
      console.log(`[practice] play ready ${Date.now() - opened} ms`)
    } catch (error) {
      console.warn('Could not open the piece for practice', error)
      status.value = 'failed'
    }
  }

  /** The open score of Shared is this piece from now on; without one (its
   * adding was undone), it is only looked at again. */
  async function keepAs(added: Piece | undefined) {
    if (!guest.value) return
    piece.value = added ?? guestPiece(guest.value)
    record = undefined
    if (added) await save()
  }

  /** Pauses, with the practice so far saved, before the editor opens. */
  async function rest() {
    if (state.playing) session.value?.pause()
    await save()
  }

  /** The open piece as edited, corrected or updated (its details, and with
   * `scoreChanged` its score), kept at the measure it is on. After the editor
   * (`edited`, opened on a `rest`) that is where its save moved the practice
   * place to with the measures. */
  async function correct(
    corrected: Piece,
    scoreChanged: boolean,
    options: SurfaceOptions,
    edited = false,
  ) {
    piece.value = corrected
    if (!scoreChanged || !score.value) return
    audioReady.value = false
    try {
      const kept = edited ? await records.get(corrected.id) : undefined
      const moved = kept && record && kept.updatedAt !== record.updatedAt
      if (moved) record = kept
      else await rest()
      const at = barAt(score.value.playback.measures, state.positionMs).index
      const file = await scoreFile(
        corrected,
        { scores, shared, exporter },
        { played: true },
      )
      const loaded = await surface.open(file!, options)
      if (closed) return
      const { measures, durationMs } = loaded.playback
      const loop = moved ? kept.loop : state.loop
      state.loop = (state.loop && loopWithin(loop, measures.length)) ?? null
      state.positionMs =
        moved && kept.positionMs < durationMs
          ? kept.positionMs
          : (measures[Math.min(at, measures.length) - 1]?.startMs ?? 0)
      state.ended = false
      score.value = loaded
      start(loaded)
      await surface.player.load(loaded.playback)
      if (closed) return
      session.value!.apply()
      audioReady.value = true
    } catch (error) {
      console.warn('Could not open the corrected score', error)
      status.value = 'failed'
    }
  }

  function start(loaded: LoadedScore) {
    session.value = practice(surface.player, loaded.playback, state, undefined, {
      waitLeadMs: WAIT_LEAD_MS,
      soundDelayMs: () => preferences.get('soundDelayMs'),
    })
  }

  async function save() {
    if (!played || !piece.value || !score.value) return
    const now = Date.now()
    const playedMs =
      unsavedMs + (playingSince === undefined ? 0 : now - playingSince)
    playingSince = counting() ? now : undefined
    const looking = guestOf(piece.value.id) !== undefined
    unsavedMs = looking ? playedMs : 0
    if (looking) return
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
        playTapped = Date.now()
        keepAwake.hold()
      } else {
        keepAwake.release()
        void save()
      }
    },
  )
  // the player goes back to its start when the piece runs out; the playhead
  // on the page stays on the last bar
  watch(
    () => state.ended,
    (ended) => ended && surface.player.seek(state.positionMs),
  )
  watch(counting, (on) => {
    if (on) playingSince = Date.now()
    // a lead-in while playing: the time so far is counted, and saved with the
    // next pause, as a loop may have one every few seconds
    else if (state.playing && playingSince !== undefined) {
      unsavedMs += Date.now() - playingSince
      playingSince = undefined
    }
  })
  watch(
    () => [state.loop, state.hands, state.waiting?.timeMs] as const,
    () =>
      surface.setMarks({
        loop: state.loop,
        faded: handsFaded(state.hands),
        waitingMs: state.waiting?.timeMs ?? null,
      }),
  )
  watch(
    () => state.loop,
    () => void save(),
  )

  watch(
    () => state.appSound,
    (on) => preferences.set('appSound', on),
  )

  surface.player.setSoundDelay?.(preferences.get('soundDelayMs'))
  const unwatchDelay = preferences.watch('soundDelayMs', (ms) =>
    surface.player.setSoundDelay?.(ms),
  )

  const timer = setInterval(() => session.value?.tick(), TICK_MS)

  /** Does what the learner did on the music in the score WebView. */
  function gestured(gesture: SheetGesture) {
    const s = session.value
    if (!s) return
    if (gesture.kind === 'seek-bar') s.seekBar(gesture.bar)
    else if (gesture.kind === 'scrub-start') s.scrubStart()
    else if (gesture.kind === 'scrub') s.seek(gesture.timeMs)
    else if (gesture.kind === 'scrub-end') s.scrubEnd()
    else if (gesture.kind === 'loop') s.setLoop(gesture.loop)
  }

  /** The score WebView saw its playhead move (at `at`, the device clock). */
  function playheadMoved(at: number) {
    if (playTapped)
      console.log(`[practice] play to playhead ${at - playTapped} ms`)
    playTapped = 0
  }

  // out of sight the music stops where it is; and the system may end an app
  // in the background without another word
  const onSuspend = () => {
    if (state.playing) session.value?.pause()
    void save()
  }
  Application.on(Application.suspendEvent, onSuspend)

  onUnmounted(() => {
    Application.off(Application.suspendEvent, onSuspend)
    closed = true
    clearInterval(timer)
    unwatchDelay()
    if (state.playing) session.value?.pause()
    surface.close()
    keepAwake.release()
    void save()
  })

  return {
    save,
    rest,
    correct,
    keepAs,
    guest,
    surface,
    status,
    piece,
    score,
    session,
    state,
    audioReady,
    lastLoop,
    open,
    gestured,
    playheadMoved,
  }
}
