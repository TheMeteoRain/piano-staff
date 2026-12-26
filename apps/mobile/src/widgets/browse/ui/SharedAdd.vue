<script setup lang="ts">
// In the player bar: puts the picked score of Shared in the Library, while
// it isn't there.
import type { SharedPiece } from '@piano-staff/core'
import { Button } from '@/shared/ui/button'
import type { SharedBrowsing } from '../model/shared'

defineProps<{ piece: SharedPiece; shared: SharedBrowsing }>()
</script>

<template>
  <Button
    v-if="!shared.ownOf(piece)"
    kind="icon"
    icon="plus"
    :label="shared.failed.value === piece.id ? 'Try again' : 'Add to library'"
    :loading="shared.adding.value === piece.id"
    @press="shared.add(piece)"
  />
</template>
