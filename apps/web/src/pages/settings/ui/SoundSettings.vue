<script setup lang="ts">
// Settings › Sound: the sound delay, with the calibration that the cog
// of an open score opens too.
import { ref } from 'vue'
import { CalibrateRow, CalibrateSound, useSoundOutput } from '@/features/calibrate-sound'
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
    <CalibrateRow :delay="delay" @calibrate="calibrating = true" />
  </SettingsGroup>
  <CalibrateSound v-model:open="calibrating" :output="output" />
</template>
