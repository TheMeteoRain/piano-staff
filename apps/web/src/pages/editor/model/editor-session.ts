import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import {
  PAPER_VIEW,
  scoreFacts,
  type BarPlaces,
  type DetailChanges,
  type PageView,
  type Piece,
  type PieceDraft,
  type LoadedScore,
  type Transcription,
  maestroOf,
} from '@piano-staff/core'
import {
  applyPatches,
  clampCaret,
  corrected,
  diffScore,
  history,
  importedScore,
  lineScore,
  measureMapByIds,
  measuresThrownOff,
  measureTicks,
  newScoreXml,
  readMusicXml,
  remapPractice,
  sameMeasures,
  savedScore,
  startCaret,
  trimmedMusicXml,
  withBreaks,
  withoutHalfSlurs,
  writeMusicXml,
  type Caret,
  type DetailsSaved,
  type EditResult,
  type EditScore,
  type History,
  type NewScore,
} from '@piano-staff/core/score-edit'
import { markAdded, spliceLine } from '@piano-staff/engine'
import { useAdapters } from '@/shared/adapters'
import { whenHidden } from '@/shared/lib/app-hidden'
import { usePreference } from '@/shared/lib/preferences'

export type EditorStatus = 'loading' | 'ready' | 'missing' | 'failed'
/** the save line: nothing unsaved, edits not saved yet, saving them, or
 * the last save failed */
export type SaveState = 'saved' | 'unsaved' | 'saving' | 'failed' | 'changed'

// the draft of a new piece not saved yet is kept under this id
const NEW_DRAFT = 'new'
// the music is laid out afresh this long after the last edit
const FRESH_MS = 2000

interface EditState {
  score: EditScore
  caret: Caret
}

/** The first part's measure ids whose measure (in any part) differs
 * between two scores. */
function changedBars(before: EditScore, after: EditScore): string[] {
  const count = Math.max(
    before.parts[0]!.measures.length,
    after.parts[0]!.measures.length,
  )
  const ids: string[] = []
  for (let i = 0; i < count; i++)
    if (
      after.parts.some((p, k) => p.measures[i] !== before.parts[k]?.measures[i])
    ) {
      const id =
        after.parts[0]!.measures[i]?.id ?? before.parts[0]!.measures[i]?.id
      if (id) ids.push(id)
    }
  return ids
}

const bytes = (xml: string) =>
  new TextEncoder().encode(xml).buffer as ArrayBuffer
const measureIds = (s: EditScore) => s.parts[0]!.measures.map((m) => m.id)

/**
 * A piece opened in the score editor: the piece as saved (its file with its
 * saved patches applied) read into the editor's model, the caret, and undo
 * and redo for this visit.
 *
 * Every edit is engraved in two steps (ARCHITECTURE.md, Score editor: engine
 * findings): the edited line alone at once, spliced into its page, then the
 * whole score in the background with the line breaks it has on screen, the
 * newest edit only, rendering only the pages whose measures changed. Two
 * seconds after the last edit the score is laid out afresh, and only the
 * pages whose measures moved are swapped.
 *
 * Nothing is saved until Save (DESIGN.md, Score editor › Saving): it adds
 * one patch, from the piece as saved to the score now, to the piece's saved
 * patches, and moves the practice loop and position with measures it moved
 * or deleted. A new piece joins the library on its first save: its file is
 * the New piece dialog's MusicXML, with that patch on top. After each edit
 * the unsaved edits are kept on the device as the piece's draft (one patch,
 * based on the saved state; a new piece's under "new", with what it starts
 * from), so a reload or a crash doesn't lose them; the next visit offers it
 * to restore. Leaving without saving drops it.
 *
 * Listen plays the score from the caret through the practice player.
 *
 * A piece Maestro transcribed comes with what it read (its line crops and
 * the measures to check) and the score as read, for To check; marking a
 * line checked is kept at once, as it changes no music.
 *
 * The pages are printed pages, or, with `screen` (phone), pages of that
 * view, engraved anew whenever it changes.
 */
export function useEditorSession(screen: () => PageView | undefined = () => undefined) {
  const { scores, notation, exporter, player, practice } = useAdapters()
  const barNumbers = usePreference('barNumbers')
  const status = ref<EditorStatus>('loading')
  const piece = shallowRef<Piece>()
  const score = shallowRef<EditScore>()
  const caret = shallowRef<Caret>(startCaret())
  const pages = shallowRef<string[]>([])
  const saveState = ref<SaveState>('saved')
  /** edits since the last save (a new piece not saved yet has something
   * to save without them) */
  const edited = ref(false)
  /** a draft of unsaved edits found when the piece opened, until it is
   * restored or discarded */
  const draft = shallowRef<PieceDraft>()
  /** when Save last ran in this visit, until the next edit */
  const savedAt = shallowRef<Date>()
  /** a new piece not saved yet: what it starts from */
  const fresh = shallowRef<PieceDraft['start']>()
  const canUndo = ref(false)
  const canRedo = ref(false)
  const listening = ref(false)
  /** what Maestro read, for a piece it transcribed */
  const transcription = shallowRef<Transcription>()
  /** the score as Maestro read it, with transcription */
  const imported = shallowRef<EditScore>()
  /** the score as last saved */
  let saved: EditScore | undefined
  let edits: History<EditState> | undefined
  /** where each measure is on the pages shown */
  let bars: BarPlaces = {}
  const view = () => ({ ...(screen() ?? PAPER_VIEW), barNumbers: barNumbers.value })
  watch(
    () => JSON.stringify(screen()),
    () => {
      if (!score.value) return
      // nothing laid out for the old view is kept
      bars = {}
      void engraveFull('fresh')
    },
  )

  // --- engraving
  /** measures edited since the last full engraving was asked for */
  const dirty = new Set<string>()
  let running = false
  let wanted: 'keep' | 'fresh' | undefined
  let freshTimer: ReturnType<typeof setTimeout> | undefined

  /** The edited line alone, spliced into its page; only when every changed
   * measure is on one line of the pages shown. */
  function engraveLine(s: EditScore, changed: string[]) {
    const lines = new Set(changed.map((id) => bars[id]?.line))
    const [line] = lines
    if (!changed.length || lines.size !== 1 || line === undefined) return
    const on = s.parts[0]!.measures.flatMap((m, i) =>
      bars[m.id]?.line === line ? [i] : [],
    )
    const page = bars[changed[0]!]!.page - 1
    notation
      .engrave(writeMusicXml(lineScore(s, on[0]!, on.at(-1)!)), view(), {
        mode: 'line',
      })
      .then(({ pages: [svg] }) => {
        const now = pages.value
        if (!svg || now[page] === undefined) return
        pages.value = now.map((p, i) => (i === page ? spliceLine(p, svg) : p))
      })
      .catch((error: unknown) => console.warn('Could not engrave the line', error))
  }

  /** A full engraving: `keep` keeps the line breaks shown and renders the
   * changed pages; `fresh` lays the music out anew. Only the newest is
   * engraved: asked for while one runs, it runs once that one is done. */
  async function engraveFull(kind: 'keep' | 'fresh') {
    wanted = wanted === 'fresh' ? 'fresh' : kind
    if (running) return
    running = true
    try {
      while (wanted && score.value) {
        const mode = wanted
        wanted = undefined
        const s = score.value
        const keep = { bars, dirty: [...dirty] }
        dirty.clear()
        const fresh = mode === 'fresh' || !pages.value.length
        const result = await notation.engrave(
          writeMusicXml(fresh ? s : withBreaks(s, bars)),
          view(),
          fresh ? { mode: 'full' } : { mode: 'full', keep },
        )
        const before = pages.value
        // a page whose measures sit on the same lines as before is the
        // same page: the one shown stays
        const same = (i: number) =>
          before[i] !== undefined &&
          !keep.dirty.some((id) => bars[id]?.page === i + 1) &&
          JSON.stringify(onPage(bars, i + 1)) ===
            JSON.stringify(onPage(result.bars, i + 1))
        pages.value = result.pages.map((p, i) =>
          p === null || (fresh && same(i)) ? (before[i] ?? '') : p,
        )
        bars = result.bars
      }
    } catch (error) {
      console.warn('Could not engrave the score', error)
    } finally {
      running = false
    }
  }

  // --- the preview of a symbol before it is added
  /** the pages with the previewed symbol on its line */
  const previewPages = shallowRef<string[]>()
  let previewing = 0

  /** Shows the score as an edit would make it, the marks it adds taken into
   * `previewed` (drawn in the accent at 55%): the line it changes engraved
   * alone, before and after, and spliced into its page. Only an edit within
   * one line of the pages shown that keeps the measures previews; none
   * clears the preview. */
  async function preview(next: EditScore | undefined) {
    const token = ++previewing
    previewPages.value = undefined
    const s = score.value
    if (!next || !s || next === s) return
    const changed = changedBars(s, next)
    const lines = new Set(changed.map((id) => bars[id]?.line))
    const [line] = lines
    if (
      !changed.length ||
      lines.size !== 1 ||
      line === undefined ||
      measureIds(s).join() !== measureIds(next).join()
    )
      return
    const on = s.parts[0]!.measures.flatMap((m, i) =>
      bars[m.id]?.line === line ? [i] : [],
    )
    const page = bars[changed[0]!]!.page - 1
    const alone = (x: EditScore) =>
      notation
        .engrave(writeMusicXml(lineScore(x, on[0]!, on.at(-1)!)), view(), { mode: 'line' })
        .then((e) => e.pages[0])
    try {
      const [before, after] = await Promise.all([alone(s), alone(next)])
      const now = pages.value
      if (token !== previewing || !before || !after || now[page] === undefined) return
      const svg = markAdded(before, after, 'previewed')
      previewPages.value = now.map((p, i) => (i === page ? spliceLine(p, svg) : p))
    } catch (error) {
      console.warn('Could not engrave the preview', error)
    }
  }

  function redraw(before: EditScore, after: EditScore) {
    void preview(undefined)
    const changed = changedBars(before, after)
    for (const id of changed) dirty.add(id)
    const sameBars =
      before.parts[0]!.measures.length === after.parts[0]!.measures.length
    if (sameBars) engraveLine(after, changed)
    void engraveFull('keep')
    clearTimeout(freshTimer)
    freshTimer = setTimeout(() => void engraveFull('fresh'), FRESH_MS)
  }

  // --- saving
  // draft writes, one after another
  let drafting: Promise<void> = Promise.resolve()
  function keepDraft(work: (id: string) => Promise<void>) {
    const id = piece.value?.id ?? (fresh.value && NEW_DRAFT)
    if (!id) return drafting
    drafting = drafting
      .then(() => work(id))
      .catch((error: unknown) =>
        console.warn('Could not keep the unsaved edits on the device', error),
      )
    return drafting
  }

  /** After the score changed: the save line, and the draft written again
   * (or dropped once the score is as saved). */
  function changed() {
    const s = score.value
    if (!s || !saved || saveState.value === 'saving') return
    const patch = diffScore(saved, s)
    edited.value = patch.length > 0
    // a new piece has something to save until its first save
    saveState.value = edited.value || fresh.value ? 'unsaved' : 'saved'
    if (edited.value) savedAt.value = undefined
    const base = piece.value?.edits ?? 0
    const updatedAt = new Date().toISOString()
    void keepDraft((id) =>
      scores.saveDraft(
        id,
        edited.value
          ? { base, patch, updatedAt, ...(fresh.value && { start: fresh.value }) }
          : undefined,
      ),
    )
  }

  let saving: Promise<boolean> | undefined
  /** Saves the edits: resolves to whether the piece is saved. */
  function save(): Promise<boolean> {
    saving ??= saveNow().finally(() => (saving = undefined))
    return saving
  }
  async function saveNow(): Promise<boolean> {
    const s = score.value
    const p = piece.value
    const before = saved
    if (saveState.value === 'saved') return true
    if (!s || !before || (!p && !fresh.value)) return false
    saveState.value = 'saving'
    try {
      const last = s.parts[0]!.measures.at(-1)?.attrs.number
      const patch = diffScore(before, s)
      if (p && !(await isStill(p.id, before))) {
        saveState.value = 'changed'
        return false
      }
      let saving = p
      if (!saving && fresh.value) {
        saving = await scores.add(bytes(fresh.value.xml), {
          title: fresh.value.title,
          composer: fresh.value.composer,
          bars: readMusicXml(fresh.value.xml).parts[0]!.measures.at(-1)!.attrs.number!,
          source: 'new',
        })
        piece.value = saving
        fresh.value = undefined
        await keepDraft(() => scores.saveDraft(NEW_DRAFT, undefined))
      }
      if (patch.length || last !== saving!.bars)
        piece.value = await scores.update(saving!.id, {
          ...(patch.length && { patch, facts: scoreFacts(writeMusicXml(s)) }),
          ...(last && { bars: last }),
        })
      saved = s
      savedAt.value = new Date()
      saveState.value = 'saved'
      if (p) await keepPracticePlace(p.id, before, s)
    } catch (error) {
      console.warn('Could not save the piece', error)
      saveState.value = 'failed'
      return false
    }
    // edits made while it saved stay unsaved
    changed()
    await drafting
    return true
  }

  /** Whether the stored score is still `was`: another tab may have saved,
   * and edits on top of its measures would hide them. */
  async function isStill(id: string, was: EditScore) {
    const stored = await scores.get(id)
    const now = stored && (await savedScore(stored, { scores, exporter }))
    if (!now || now.parts.length !== was.parts.length) return false
    // the header may say other names, saved with the piece's details
    return !diffScore({ ...was, header: now.header }, now).length
  }

  /** Saves the score as it is now as another piece, which is edited from
   * then on; the one it was opened from keeps what is stored. Resolves to
   * whether it did. */
  async function saveCopy(): Promise<boolean> {
    const s = score.value
    const p = piece.value
    if (!s || !p) return false
    saveState.value = 'saving'
    try {
      const copy = await scores.add(bytes(writeMusicXml(s)), {
        title: `${p.title} (copy)`,
        composer: p.composer,
        bars: s.parts[0]!.measures.at(-1)?.attrs.number ?? p.bars,
        source: p.source,
      })
      await keepDraft((id) => scores.saveDraft(id, undefined))
      const { arranger } = p
      piece.value = arranger ? await scores.update(copy.id, { arranger }) : copy
      saved = s
      savedAt.value = new Date()
      saveState.value = 'saved'
    } catch (error) {
      console.warn('Could not save the copy', error)
      saveState.value = 'failed'
      return false
    }
    changed()
    return true
  }

  /** Leaves the edits unsaved, or the draft found on opening unrestored:
   * the draft is dropped. */
  async function discard() {
    draft.value = undefined
    saveState.value = 'saved'
    edited.value = false
    await keepDraft((id) => scores.saveDraft(id, undefined))
    if (!piece.value) fresh.value = undefined
  }

  /** The draft found when the piece opened, applied as one edit. */
  function restoreDraft() {
    const d = draft.value
    const s = score.value
    draft.value = undefined
    if (!d || !s) return
    if (!d.patch.length) return changed()
    try {
      const next = applyPatches(s, [d.patch])
      apply({ score: next, caret: clampCaret(next, caret.value) })
    } catch (error) {
      console.warn('Could not restore the unsaved edits', error)
      void discard()
    }
  }

  /** Moves the piece's practice loop and position with their measures when
   * a save moved or deleted measures. The practice record counts measures
   * in playing order as the piece is practised (its empty measures at the
   * end dropped), so both versions are timed that way. */
  async function keepPracticePlace(
    pieceId: string,
    before: EditScore,
    after: EditScore,
  ) {
    const map = measureMapByIds(measureIds(before), measureIds(after))
    if (sameMeasures(map)) return
    try {
      const record = await practice.get(pieceId)
      if (!record) return
      const timed = async (s: EditScore) => {
        const xml = writeMusicXml(s)
        return (await notation.load(bytes(trimmedMusicXml(xml) ?? xml)))
          .playback
      }
      const old = await timed(before)
      const now = await timed(after)
      await practice.save(remapPractice(record, old, now, map))
    } catch (error) {
      console.warn('Could not move the practice place with the measures', error)
    }
  }

  // --- the session
  async function open(pieceId: string) {
    try {
      const found = await scores.get(pieceId)
      const s = found && (await savedScore(found, { scores, exporter }))
      if (!found || !s) {
        status.value = 'missing'
        return
      }
      piece.value = found
      if (maestroOf(found) !== undefined) {
        const read = await scores.transcription(found.id)
        if (read) {
          imported.value = found.edits ? await importedScore(found, { scores, exporter }) : s
          transcription.value = read
        }
      }
      begin(s)
      // a draft made before a later save no longer fits: the save wins
      const kept = await scores.draft(found.id)
      if (kept?.base === found.edits) draft.value = kept
      else if (kept) void discard()
      status.value = 'ready'
      await engraveFull('fresh')
    } catch (error) {
      console.warn('Could not open the piece in the editor', error)
      status.value = 'failed'
    }
  }

  /** Editing starts from `s`, as saved. */
  function begin(s: EditScore) {
    score.value = saved = s
    caret.value = startCaret()
    savedAt.value = undefined
    saveState.value = 'saved'
    edited.value = false
    edits = history({ score: s, caret: startCaret() })
    syncHistory()
  }

  /** A new piece not set up yet: its empty page shows behind the New
   * piece dialog, or behind the prompt for the draft of a new piece not
   * saved. Nothing is kept. */
  async function openNew(details: NewScore) {
    const kept = await scores.draft(NEW_DRAFT).catch(() => undefined)
    if (kept?.start) {
      draft.value = kept
      fresh.value = kept.start
      begin(readMusicXml(kept.start.xml))
    } else score.value = readMusicXml(newScoreXml(details))
    status.value = 'ready'
    await engraveFull('fresh')
  }

  /** Starts writing a new piece from the New piece dialog's details. It
   * joins the library when it is first saved. */
  async function create(details: NewScore) {
    fresh.value = {
      xml: newScoreXml(details),
      title: details.title.trim(),
      composer: details.composer.trim(),
    }
    begin(readMusicXml(fresh.value.xml))
    changed()
    pages.value = []
    await engraveFull('fresh')
  }

  function syncHistory() {
    canUndo.value = !!edits?.canUndo
    canRedo.value = !!edits?.canRedo
  }

  /** Takes an edit: the score and caret it gives, as one undo step. */
  function apply(result: EditResult) {
    const before = score.value
    caret.value = result.caret
    if (!before || result.score === before) return
    const after = withoutHalfSlurs(before, result.score)
    score.value = after
    edits?.push({ score: after, caret: result.caret })
    syncHistory()
    redraw(before, after)
    changed()
  }

  /** Shows a score that isn't an edit (Play it in's draft), or the score
   * back as it was: engraved, but not in the history and not unsaved. */
  function showDraft(next: EditScore | undefined) {
    const before = score.value
    if (!next || !before || next === before) return
    score.value = next
    redraw(before, next)
  }

  function step(to: EditState | undefined) {
    const before = score.value
    if (!to || !before) return
    score.value = to.score
    caret.value = to.caret
    syncHistory()
    redraw(before, to.score)
    changed()
  }

  /** Marks issue `issue` of the transcription (a less confident line)
   * checked, and keeps that with the piece. */
  async function markChecked(issue: number) {
    const t = transcription.value
    const p = piece.value
    if (!t || !p) return
    transcription.value = {
      ...t,
      issues: t.issues.map((x, i) =>
        i === issue && x.kind === 'unsure' ? { ...x, checked: true } : x,
      ),
    }
    await scores
      .saveTranscription(p.id, transcription.value)
      .catch((error: unknown) => console.warn('Could not keep the line checked', error))
  }

  /** What the learner changed in the piece's details: its title, composer
   * and arranger are kept at once; the key, time and tempo correct the score
   * as one edit, undone and saved like the others. */
  async function saveDetails(
    { record, correction }: DetailChanges,
    anyway: boolean,
  ): Promise<DetailsSaved> {
    const s = score.value!
    const next = correction && corrected(s, correction)
    const measures = next ? measuresThrownOff(s, next) : 0
    if (measures && !anyway)
      return { kind: 'off', measures, time: correction!.time!.join('/') }
    if (Object.keys(record).length)
      piece.value = await scores.update(piece.value!.id, record)
    if (next) apply({ score: next, caret: clampCaret(next, caret.value) })
    return { kind: 'saved', piece: piece.value! }
  }

  // --- Listen: the score as it is now, played from the caret
  // the score last loaded into the player, and that load (the piano's
  // samples may still be loading when Listen is pressed again)
  let heard:
    | { score: EditScore; loaded: LoadedScore; ready: Promise<void> }
    | undefined
  let watching = 0
  /** while Listen sounds: the score it plays and where it is */
  const heardAt = shallowRef<{ score: LoadedScore; positionMs: number }>()
  function stopListening() {
    listening.value = false
    heardAt.value = undefined
    cancelAnimationFrame(watching)
    player.stop()
  }
  async function listen() {
    const s = score.value
    if (listening.value || !s) return stopListening()
    listening.value = true
    try {
      if (heard?.score !== s) {
        const loaded = await notation.load(bytes(writeMusicXml(s)))
        heard = {
          score: s,
          loaded,
          ready: player.load(loaded.playback),
        }
      }
      const { loaded, ready } = heard
      const { playback } = loaded
      await ready
      if (!listening.value) return
      // the practice settings never carry over: the whole piece, as written
      player.setLoop(null)
      player.setTempo(1)
      player.setMetronome('off')
      player.setAppSound(true)
      for (const part of ['rh', 'lh', 'other'] as const)
        player.setMuted(part, false)
      const c = caret.value
      const id = s.parts[0]!.measures[c.measure]?.id
      const i = playback.measures.findIndex((m) => m.id === id)
      const bar = playback.measures[i]
      const end = playback.measures[i + 1]?.startMs ?? playback.durationMs
      const fromMs = bar
        ? bar.startMs +
          ((end - bar.startMs) * c.tick) /
            (measureTicks(s, c.part, c.measure) || 1)
        : 0
      player.play(fromMs)
      // listening ends with the piece
      const follow = () => {
        if (!player.playing()) return stopListening()
        heardAt.value = { score: loaded, positionMs: player.position() }
        watching = requestAnimationFrame(follow)
      }
      watching = requestAnimationFrame(follow)
    } catch (error) {
      console.warn('Could not play the score', error)
      heard = undefined
      listening.value = false
    }
  }

  whenHidden(() => {
    if (listening.value) stopListening()
  })
  onBeforeUnmount(() => {
    clearTimeout(freshTimer)
    if (listening.value) stopListening()
  })

  return {
    status,
    piece,
    score,
    caret,
    pages,
    /** the pages as shown: with the previewed symbol, while there is one */
    shown: computed(() => previewPages.value ?? pages.value),
    preview,
    saveState,
    /** whether leaving would lose edits */
    unsaved: computed(() => edited.value),
    /** whether Save has something to save */
    canSave: computed(() => saveState.value !== 'saved'),
    savedAt,
    draft,
    /** the title of the piece, or of a new piece not saved yet */
    title: computed(() => piece.value?.title ?? fresh.value?.title),
    canUndo,
    canRedo,
    listening,
    heardAt,
    transcription,
    imported,
    markChecked,
    open,
    openNew,
    create,
    apply,
    /** moves the caret without an edit */
    moveTo: (next: Caret) => (caret.value = next),
    undo: () => step(edits?.undo()),
    redo: () => step(edits?.redo()),
    save,
    saveCopy,
    discard,
    restoreDraft,
    saveDetails,
    listen,
    showDraft,
    stopListening: () => {
      if (listening.value) stopListening()
    },
  }
}

/** The measures on a page of an engraving, with their lines counted from
 * the page's first. */
function onPage(bars: BarPlaces, page: number) {
  const on = Object.entries(bars).filter(([, p]) => p.page === page)
  const first = on[0]?.[1].line ?? 0
  return on.map(([id, p]) => [id, p.line - first])
}
