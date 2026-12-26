// The learner's own order (FEATURES.md › Own order): which sort a list is in,
// and moving a piece in it from its menu's Change place. A collection opens in
// its own order, and so does a stage of the Library once the learner put it in
// one, until they pick another sort there.
import { computed, ref, watch, type Ref } from 'nativescript-vue'
import {
  placesFor,
  reordered,
  stageLabel,
  stageSort,
  withAt,
  type Collection,
  type LibrarySort,
  type LibraryStage,
  type Piece,
} from '@piano-staff/core'
import type { useMoveStage } from '@/features/move-stage'
import { usePreference } from '@/shared/lib/preferences'
import type { Choice } from '@/shared/ui/choice'

export function useOwnOrder(from: {
  stage: Ref<LibraryStage>
  /** the open collection */
  collection: Ref<Collection | undefined>
  /** the pieces on show, in their order */
  shown: () => Piece[]
  arrangeIn: (collection: Collection, pieceIds: string[]) => Promise<void>
  arrange: ReturnType<typeof useMoveStage>['arrange']
}) {
  const { stage, collection } = from
  const ownOrder = usePreference('ownOrder')
  const kept = () => ownOrder.value.split(',').filter(Boolean)
  function keepOrdered(s: LibraryStage, on: boolean) {
    ownOrder.value = [
      ...kept().filter((o) => o !== s),
      ...(on ? [s] : []),
    ].join(',')
  }
  const picked = ref<LibrarySort>()
  watch(stage, () => (picked.value = undefined))
  const sort = computed<LibrarySort>({
    get: () =>
      picked.value ??
      (collection.value || kept().includes(stage.value)
        ? 'order'
        : stageSort(stage.value)),
    set: (next) => {
      picked.value = next
      if (!collection.value) keepOrdered(stage.value, next === 'order')
    },
  })

  /** Stores the list on show with `piece` moved to place `to`. */
  async function putAt(piece: Piece, to: number) {
    const list = withAt(from.shown(), piece, to)
    const on = stage.value
    const c = collection.value
    const was = sort.value
    // from another sort the whole list takes on the order it has on show
    const taken = was !== 'order'
    if (c) await from.arrangeIn(c, reordered(c.pieceIds, list.map((p) => p.id)))
    await from.arrange(
      c
        ? []
        : placesFor(list, taken ? undefined : piece.id).map((m) => ({
            piece: m.piece,
            to: { place: m.place },
          })),
      taken
        ? `${c?.name ?? (on === 'all' ? 'Library' : stageLabel(on))} is now in your own order`
        : undefined,
      async () => {
        if (c) await from.arrangeIn(c, c.pieceIds)
        if (stage.value === on) sort.value = was
        else if (!c) keepOrdered(on, false)
      },
    )
    if (taken) sort.value = 'order'
  }
  /** where a piece's menu can move it in the list */
  function orderChoices(piece: Piece): Choice[] {
    const shown = from.shown()
    const at = shown.findIndex((p) => p.id === piece.id)
    const last = shown.length - 1
    return [
      { label: 'To the top', to: 0, on: at > 1 },
      { label: 'Up', to: at - 1, on: at > 0 },
      { label: 'Down', to: at + 1, on: at < last },
      { label: 'To the end', to: last, on: at < last - 1 },
    ]
      .filter((c) => c.on)
      .map(({ label, to }) => ({ label, run: () => void putAt(piece, to) }))
  }
  return { sort, orderChoices }
}
