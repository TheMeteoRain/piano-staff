<script setup lang="ts">
// On a piece's page, when Shared has a newer version of its score: what that
// means, and Update. A failed update says so in its place.
import { computed } from 'vue'
import type { Piece } from '@piano-staff/core'
import { InlineNotice } from '@/shared/ui/inline-notice'
import { useScoreUpdate } from '../model/score-update'

const props = defineProps<{
  piece: Piece
  /** gets the piece with its new score, and after Undo with the one it had,
   * when this notice may be gone */
  changed?: (piece: Piece) => void
}>()
const { available, update, updating, failed } = useScoreUpdate()
const wrong = computed(() => failed.value === props.piece.id)
</script>

<template>
  <InlineNotice
    v-if="available(piece)"
    heads-up
    icon="rotate-cw"
    title="Update available"
    :body="
      wrong
        ? 'It couldn’t be updated. Check your connection.'
        : 'Shared has a newer version of this score. Your stage, collections and practice stay.'
    "
    :action="wrong ? 'Try again' : 'Update'"
    :loading="updating === piece.id"
    @action="update(piece, { changed })"
  />
</template>
