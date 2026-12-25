<script setup lang="ts">
// What to do with a piece of Shared: practise it, in the Library or not, and
// add the picked score to the Library while it isn't there.
import { computed } from 'vue'
import type { SharedPiece } from '@piano-staff/core'
import { Button } from '@/shared/ui/button'
import type { SharedBrowsing } from '../model/shared'

const props = defineProps<{ piece: SharedPiece; shared: SharedBrowsing }>()
const own = computed(() => props.shared.ownOf(props.piece))
</script>

<template>
  <template v-if="!own">
    <p
      v-if="shared.failed.value === piece.id"
      role="alert"
      class="max-w-[180px] text-meta font-semibold text-warn"
    >
      It couldn’t be added. Check your connection.
    </p>
    <Button
      kind="ghost"
      size="touch"
      icon="plus"
      :label="shared.failed.value === piece.id ? 'Try again' : 'Add to library'"
      :loading="shared.adding.value === piece.id"
      class="w-11 gap-0 px-0 @sidebar/shell:h-10 @[1080px]/shell:w-auto @[1080px]/shell:gap-2 @[1080px]/shell:px-4 [&>span]:sr-only @[1080px]/shell:[&>span]:not-sr-only"
      @press="shared.add(piece)"
    />
  </template>
  <Button
    size="touch"
    label="Open"
    class="@sidebar/shell:h-10"
    @press="shared.open(piece)"
  />
</template>
