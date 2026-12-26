<script setup lang="ts">
// The settings of the drill being played, from the cog in its bar: a dialog,
// or a bottom sheet on a phone. The round waits while it is open.
import { provide } from 'vue'
import { SETTINGS, type DrillKind } from '@piano-staff/core'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { settingsView } from '@/shared/ui/settings-row'
import DrillRows from './DrillRows.vue'

defineProps<{ kind: DrillKind }>()
const open = defineModel<boolean>('open', { required: true })
provide(settingsView, {
  described: true,
  searching: () => false,
  row: (id) => SETTINGS.find((s) => s.id === id),
  shows: () => true,
})
</script>

<template>
  <BottomSheet v-model:open="open" title="Exercise settings">
    <div class="divide-y divide-hair">
      <DrillRows :kind="kind" />
    </div>
    <p class="mt-3 text-meta text-ink-2">
      Round length and your misses count from the next round.
    </p>
  </BottomSheet>
</template>
