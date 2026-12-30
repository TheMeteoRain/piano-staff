<script setup lang="ts">
// The settings of playing a score, in Settings › Practice and behind the cog
// of an open score. With Wait mode on, a line says why it can't wait yet.
import type { MidiKeyboard } from '@/shared/lib/midi-keyboard'
import { usePreference } from '@/shared/lib/preferences'
import { useWaitMode } from '@/shared/lib/wait-mode'
import { MidiRefused } from '@/shared/ui/midi-refused'
import { SettingsRow } from '@/shared/ui/settings-row'
import { Switch } from '@/shared/ui/switch'

defineProps<{ midi: MidiKeyboard }>()
const wait = useWaitMode()
const getReady = usePreference('leadInAfterPause')
const loopLeadIn = usePreference('loopLeadIn')
</script>

<template>
  <SettingsRow id="wait-mode">
    <span
      v-if="!midi.supported"
      class="text-control font-semibold whitespace-nowrap text-ink-2"
      >Not supported</span
    >
    <template v-else>
      <span
        v-if="wait && !midi.connected.value && !midi.refused.value"
        class="text-control text-ink-2"
        >No keyboard</span
      >
      <Switch v-model="wait" aria-label="Wait mode" />
    </template>
  </SettingsRow>
  <MidiRefused v-if="wait && midi.refused.value" :midi="midi" />
  <SettingsRow id="countdown-after-a-pause">
    <Switch v-model="getReady" aria-label="Countdown after a pause" />
  </SettingsRow>
  <SettingsRow id="empty-measure-first">
    <Switch v-model="loopLeadIn" aria-label="Empty measure first" />
  </SettingsRow>
</template>
