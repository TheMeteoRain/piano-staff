<script setup lang="ts">
// About this piece, opened from the title in practice: all that is known of
// it. A piece of the learner's can be corrected from here (Edit details) and
// takes a newer score from Shared; one of Shared has to be in the Library first.
import { computed, ref, shallowRef, watch } from 'vue'
import {
  collectionNames,
  detailTexts,
  pieceFacts,
  sharedFacts,
  type DetailChanges,
  type Fact,
  type Piece,
  type SharedPiece,
  type SharedVersion,
} from '@piano-staff/core'
import { readScoreFile, saveDetails } from '@piano-staff/core/score-edit'
import { pieceMusic, sharedMusic } from '@/entities/music'
import { DetailsDialog, FactList } from '@/entities/piece'
import { useAdapters } from '@/shared/adapters'
import { libraryChanges } from '@/shared/lib/library-changes'
import { ScoreUpdate, UpdateQuestion, useScoreUpdate } from '@/widgets/browse'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

const props = defineProps<{
  piece?: Piece
  guest?: { piece: SharedPiece; version: SharedVersion }
  durationMs?: number
  adding: boolean
  addFailed: boolean
  /** keeps the practice so far, so the list has it */
  keep: () => Promise<void>
}>()
const emit = defineEmits<{
  add: []
  /** its details were corrected, and maybe its score */
  corrected: [piece: Piece, score: boolean]
  editor: []
}>()
const open = defineModel<boolean>('open', { required: true })
const adapters = useAdapters()
const title = computed(() => props.piece?.title ?? props.guest?.piece.title ?? '')
const facts = shallowRef<Fact[]>([])
const editing = ref(false)

let turn = 0
async function list() {
  const mine = ++turn
  const { piece, guest, durationMs } = props
  const music = piece
    ? pieceMusic(piece, adapters)
    : guest && sharedMusic(guest.version, adapters)
  if (!music) return
  await props.keep()
  const [read, record, collections] = await Promise.all([
    music
      .score()
      .then((file) => (file ? readScoreFile(file, adapters.exporter) : {}))
      .catch(() => ({})),
    piece && adapters.practice.get(piece.id),
    piece ? adapters.collections.list() : [],
  ])
  if (mine !== turn) return
  facts.value = piece
    ? pieceFacts(piece, {
        record,
        read: { ...read, durationMs },
        collections: collectionNames(collections, piece.id),
      })
    : sharedFacts(guest!.piece, guest!.version, { ...read, durationMs })
}
watch([open, () => props.piece, () => props.durationMs], ([now]) => {
  if (now) list().catch((error: unknown) => console.warn('Could not list a piece’s details', error))
})

const { look, asking } = useScoreUpdate()
watch([open, () => props.piece], ([now, piece]) => {
  if (now && piece) void look([piece])
})
// the question takes this dialog's place
watch(asking, (now) => {
  if (now) open.value = false
})
/** the new score shows behind, with Undo in the toast */
function updated(piece: Piece) {
  open.value = false
  emit('corrected', piece, true)
}

function edit() {
  open.value = false
  editing.value = true
}
async function correct(changes: DetailChanges, anyway: boolean) {
  const saved = await saveDetails(props.piece!.id, changes, adapters, { anyway })
  if (saved.kind === 'saved') {
    libraryChanges.value++
    emit('corrected', saved.piece, !!changes.correction)
  }
  return saved
}
</script>

<template>
  <Dialog v-model:open="open" title="About this piece" :width="560">
    <ScoreUpdate v-if="piece" :piece="piece" class="mb-5" :changed="updated" />
    <FactList :title="title" :facts="facts" />
    <template #footer>
      <template v-if="piece">
        <Button kind="ghost" icon="pencil" label="Edit details" @press="edit" />
      </template>
      <template v-else>
        <p class="me-auto text-meta" :class="addFailed ? 'font-semibold text-warn' : 'text-ink-2'">
          {{
            addFailed
              ? 'It couldn’t be added. Check your connection.'
              : 'Add it to your library to edit its details.'
          }}
        </p>
        <Button
          kind="ghost"
          icon="plus"
          :label="addFailed ? 'Try again' : 'Add to library'"
          :loading="adding"
          @press="emit('add')"
        />
      </template>
    </template>
  </Dialog>
  <UpdateQuestion />
  <DetailsDialog
    v-if="piece"
    v-model:open="editing"
    :details="detailTexts(piece)"
    :quarters="piece.facts?.tempo?.quarters"
    :save="correct"
    @editor="emit('editor')"
  />
</template>
