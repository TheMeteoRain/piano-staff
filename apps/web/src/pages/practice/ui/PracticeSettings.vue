<script setup lang="ts">
// The settings of playing a score, from the cog in the top bar: a dialog, or
// a bottom sheet on a phone. The music is paused while it is open.
import { provide } from 'vue'
import { SETTINGS } from '@piano-staff/core'
import { CalibrateRow } from '@/features/calibrate-sound'
import { PracticeRows } from '@/features/practice-settings'
import type { MidiKeyboard } from '@/shared/lib/midi-keyboard'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { settingsView } from '@/shared/ui/settings-row'

defineProps<{
  midi: MidiKeyboard
  /** the sound's delay, in ms */
  delay: number
  /** the piano is loaded, so the sound can be calibrated */
  calibratable: boolean
}>()
const emit = defineEmits<{ calibrate: [] }>()
const open = defineModel<boolean>('open', { required: true })
provide(settingsView, {
  described: true,
  searching: () => false,
  row: (id) => SETTINGS.find((s) => s.id === id),
  shows: () => true,
})
</script>

<template>
  <BottomSheet v-model:open="open" title="Practice settings">
    <div class="divide-y divide-hair">
      <PracticeRows :midi="midi" />
      <CalibrateRow
        :delay="delay"
        :disabled="!calibratable"
        @calibrate="emit('calibrate')"
      />
    </div>
  </BottomSheet>
</template>
