<script setup lang="ts">
// About this score, from the title or More in practice: all that is known of
// it, a row each, with "–" for what isn't. A piece of the learner's can be
// corrected from here (Edit details) and takes a newer score from Shared; one
// of Shared has to be in the Library first.
import { ref, shallowRef, watch } from 'nativescript-vue'
import { Screen } from '@nativescript/core'
import {
  detailTexts,
  type DetailChanges,
  type Fact,
  type Piece,
} from '@piano-staff/core'
import { saveDetails } from '@piano-staff/core/score-edit'
import { DetailsDialog, FactList, loadFacts } from '@/entities/piece'
import { ScoreUpdate, useScoreUpdate } from '@/widgets/browse'
import { useAdapters } from '@/shared/adapters'
import { libraryChanges } from '@/shared/lib/library-changes'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'

const props = defineProps<{
  piece: Piece
  /** it is a score of Shared that isn't in the Library */
  guest: boolean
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
const facts = shallowRef<Fact[]>([])
const editing = ref(false)
const HEIGHT = Screen.mainScreen.heightDIPs * 0.55

let turn = 0
async function list() {
  const mine = ++turn
  await props.keep()
  const found = await loadFacts(props.piece, adapters, props.durationMs)
  if (mine === turn) facts.value = found
}
const { look } = useScoreUpdate()
watch([open, () => props.piece, () => props.durationMs], ([now]) => {
  if (!now) return
  list().catch((error: unknown) =>
    console.warn('Could not list a score’s details', error),
  )
  if (!props.guest) void look([props.piece])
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
  const saved = await saveDetails(props.piece.id, changes, adapters, { anyway })
  if (saved.kind === 'saved') {
    libraryChanges.value++
    emit('corrected', saved.piece, !!changes.correction)
  }
  return saved
}
</script>

<template>
  <BottomSheet v-model:open="open" title="About this score">
    <ScoreUpdate v-if="!guest" :piece="piece" :changed="updated" />
    <ScrollView :height="HEIGHT">
      <FactList :facts="facts" />
    </ScrollView>
    <Button
      v-if="!guest"
      kind="ghost"
      icon="pencil"
      label="Edit details"
      class="about-action"
      @press="edit"
    />
    <template v-else>
      <Label
        :text="
          addFailed
            ? 'It couldn’t be added. Check your connection.'
            : 'Add it to your library to edit its details.'
        "
        textWrap="true"
        :class="['about-add', { failed: addFailed }]"
      />
      <Button
        kind="ghost"
        icon="plus"
        :label="addFailed ? 'Try again' : 'Add to library'"
        :loading="adding"
        class="about-action"
        @press="emit('add')"
      />
    </template>
  </BottomSheet>
  <DetailsDialog
    v-if="!guest"
    v-model:open="editing"
    :details="detailTexts(piece)"
    :quarters="piece.facts?.tempo?.quarters"
    :save="correct"
    @editor="emit('editor')"
  />
</template>

<style>
.about-action {
  margin-top: 12;
}
.about-add {
  margin-top: 12;
  font-size: 13;
  color: var(--ink-2);
}
.about-add.failed {
  font-family: Figtree-SemiBold;
  color: var(--warn);
}
</style>
