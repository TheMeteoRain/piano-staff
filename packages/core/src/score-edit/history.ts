// Undo and redo for one visit to the editor, kept in memory as patches: each
// edit records the patch from the score before it to the score after, with
// the rest of the state after it (the caret); undo applies the patch
// reversed, redo applies it again, and a new edit after undoing drops what
// could be redone.
import type { EditScore } from './model'
import { applyPatches, diffScore, invertPatch, type Patch } from './patch'

export interface History<T extends { score: EditScore }> {
  readonly now: T
  readonly canUndo: boolean
  readonly canRedo: boolean
  /** records an edit to `state`; an edit that changes no measure is not
   * recorded */
  push(state: T): void
  /** the state before the last edit, or undefined with nothing to undo */
  undo(): T | undefined
  redo(): T | undefined
}

/** A history starting at `first`, keeping the last `limit` edits. */
export function history<T extends { score: EditScore }>(
  first: T,
  limit = 500,
): History<T> {
  const steps: { patch: Patch; state: Omit<T, 'score'> }[] = []
  let at = 0
  let now = first
  let start: Omit<T, 'score'> = first
  const restOf = (i: number) => (i ? steps[i - 1]!.state : start)
  const move = (patch: Patch) => {
    now = { ...restOf(at), score: applyPatches(now.score, [patch]) } as T
    return now
  }
  return {
    get now() {
      return now
    },
    get canUndo() {
      return at > 0
    },
    get canRedo() {
      return at < steps.length
    },
    push(state) {
      const patch = diffScore(now.score, state.score)
      if (!patch.length) return
      const { score: _, ...rest } = state
      steps.splice(at, Infinity, { patch, state: rest })
      if (steps.length > limit) start = steps.shift()!.state
      at = steps.length
      now = state
    },
    undo() {
      if (at === 0) return undefined
      return move(invertPatch(steps[--at]!.patch))
    },
    redo() {
      if (at === steps.length) return undefined
      return move(steps[at++]!.patch)
    },
  }
}
