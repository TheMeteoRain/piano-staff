<script setup lang="ts">
// Settings › Sound: the sound delay, with the calibration that Practice's ⋯
// menu opens too.
import { ref } from 'vue'
import { CalibrateSound, useSoundOutput } from '@/features/calibrate-sound'
import { Button } from '@/shared/ui/button'
import { SettingsRow } from '@/shared/ui/settings-row'
import SettingsGroup from './SettingsGroup.vue'

const calibrating = ref(false)
const output = useSoundOutput(() => false)
const { delay } = output
</script>

<template>
  <SettingsGroup
    id="sound"
    title="Sound"
    phone-note="Adjusts the delay between your sound device and the playhead in the sheet music."
  >
    <SettingsRow id="calibrate-sound">
      <span class="text-control text-ink-2 tabular-nums">{{ delay }} ms</span>
      <Button
        kind="ghost"
        label="Calibrate"
        class="pointer-coarse:h-11"
        @press="calibrating = true"
      />
    </SettingsRow>
  </SettingsGroup>
  <CalibrateSound v-model:open="calibrating" :output="output" />
</template>
