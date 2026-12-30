<script setup lang="ts">
// The sound delay with the button to its calibration, in Settings › Sound
// and behind the cog of an open score.
import { Button } from '@/shared/ui/button'
import { SettingsRow } from '@/shared/ui/settings-row'

defineProps<{ delay: number; disabled?: boolean }>()
const emit = defineEmits<{ calibrate: [] }>()
</script>

<template>
  <SettingsRow id="calibrate-sound">
    <span class="shrink-0 text-control text-ink-2 tabular-nums">{{ delay }} ms</span>
    <Button
      kind="ghost"
      label="Calibrate"
      :disabled="disabled"
      class="pointer-coarse:h-11"
      @press="emit('calibrate')"
    />
  </SettingsRow>
</template>
