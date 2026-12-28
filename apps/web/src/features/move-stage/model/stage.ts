// Moving pieces between the stages (FEATURES.md › Organising the Library ›
// Stages): from the Library's piece menu, a drag onto the stage switch,
// Start learning, the choosing bar, Practice's stage button and More, and
// the end-of-piece card's Mark as done. Only the learner moves a piece;
// playing never does. Every move shows a toast with Undo for 4 s, which
// puts each piece back in the stage it came from. A piece's practice record
// is never touched, so going back to Learning keeps its position.
import { shallowRef, watch } from 'vue'
import { STAGES, stageLabel, type Piece, type PieceChanges, type PieceStage } from '@piano-staff/core'
import type { Choice } from '@/shared/ui/choice'
import type { IconName } from '@/shared/ui/icon'
import { useAdapters } from '@/shared/adapters'
import { libraryChanges } from '@/shared/lib/library-changes'

export const TOAST_MS = 4000

export interface StageToast {
  /** "Minuet in G moved to Done", "3 pieces moved to Backlog" */
  message: string
  /** the flag when left out; the Library's toast after adding pieces to a
   * collection draws the collection's icon, a deletion's the bin */
  icon?: IconName
  /** tells one move's toast from the next */
  key: number
  undo: () => Promise<void>
}

const toast = shallowRef<StageToast>()
let moves = 0

/** The toast shown after a move, until it times out. */
export const useStageToast = () => toast

/** Shows a toast with Undo in place of the one showing. `gone` runs once
 * Undo can't be pressed any more: a second after the toast timed out, gave
 * way to another or left with its page, as it fades out still pressable. */
export function offerUndo({
  message,
  icon,
  undo,
  gone,
}: Pick<StageToast, 'message' | 'icon' | 'undo'> & { gone?: () => void }) {
  const key = ++moves
  let over = false
  const stop = watch(toast, (now) => {
    if (now?.key === key) return
    stop()
    setTimeout(() => {
      if (over) return
      over = true
      gone?.()
    }, 1000)
  })
  toast.value = {
    message,
    icon,
    key,
    undo: async () => {
      if (over) return
      over = true
      if (toast.value?.key === key) toast.value = undefined
      await undo()
    },
  }
}

/** A piece and where it goes. */
interface Move {
  piece: Piece
  to: Pick<PieceChanges, 'stage' | 'place'>
}

/** Moves pieces between stages, and in the learner's order; `changed` gets the pieces as stored after
 * a move or its Undo. */
export function useMoveStage(changed: (pieces: Piece[]) => void | Promise<void>) {
  const { scores } = useAdapters()

  /** `stored` runs before anything hears of the change. */
  async function store(moved: Move[], stored?: () => void) {
    const updated = await Promise.all(
      moved.map(({ piece, to }) => scores.update(piece.id, to)),
    )
    stored?.()
    libraryChanges.value++
    await changed(updated)
  }

  /** Moves the pieces not already there to the stage, with a toast
   * offering Undo. */
  async function moveTo(pieces: Piece[], stage: PieceStage) {
    const moving = pieces.filter((p) => p.stage !== stage)
    if (moving.length === 0) return
    await arrange(
      moving.map((piece) => ({ piece, to: { stage } })),
      `${moving.length === 1 ? moving[0]!.title : `${moving.length} scores`} moved to ${stageLabel(stage)}`,
    )
  }

  /** Changes the pieces' stages and places; `message` shows a toast whose
   * Undo puts each back, after `undone`. */
  async function arrange(moved: Move[], message?: string, undone?: () => unknown) {
    // the toast comes first: a step of First steps told meanwhile would show
    // beside it (StepNotice)
    await store(moved, () => {
      if (!message) return
      offerUndo({
        message,
        undo: async () => {
          await undone?.()
          await store(
            moved.map(({ piece, to }) => ({
              piece,
              to: {
                ...('stage' in to && { stage: piece.stage }),
                ...('place' in to && { place: piece.place }),
              },
            })),
          )
        },
      })
    })
  }

  return { moveTo, arrange }
}

/** The three stages as choices, the current one checked (none when the
 * pieces are in different stages); `hints` adds what each means. */
export const stageChoices = (
  current: PieceStage | undefined,
  move: (stage: PieceStage) => void,
  hints = false,
): Choice[] =>
  STAGES.map((s) => ({
    label: s.label,
    hint: hints ? s.hint : undefined,
    checked: s.value === current,
    run: () => move(s.value),
  }))
