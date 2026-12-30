<script setup lang="ts">
// The settings of playing a score, from the cog in the top bar: a bottom
// sheet with Settings › Practice and the sound's calibration. The music is
// paused while it is open.
import { SETTINGS } from '@piano-staff/core'
import { usePreference } from '@/shared/lib/preferences'
import { useWaitMode } from '@/shared/lib/wait-mode'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { SettingsRow } from '@/shared/ui/settings-row'
import { Switch } from '@/shared/ui/switch'

defineProps<{
  /** the phone has MIDI, which Wait mode needs */
  midi: boolean
  /** the sound's delay, in ms */
  delay: number
}>()
const emit = defineEmits<{ calibrate: [] }>()
const open = defineModel<boolean>('open', { required: true })
const wait = useWaitMode()
const getReady = usePreference('leadInAfterPause')
const loopLeadIn = usePreference('loopLeadIn')
const row = (id: string) => SETTINGS.find((s) => s.id === id)!
</script>

<template>
  <BottomSheet v-model:open="open" title="Practice settings">
    <ScrollView>
      <StackLayout>
        <SettingsRow v-if="midi" :row="row('wait-mode')" described>
          <Switch v-model="wait" accessibilityLabel="Wait mode" />
        </SettingsRow>
        <SettingsRow
          :row="row('countdown-after-a-pause')"
          described
          :divider="midi"
        >
          <Switch
            v-model="getReady"
            accessibilityLabel="Countdown after a pause"
            testID="practice-countdown-after-a-pause"
          />
        </SettingsRow>
        <SettingsRow :row="row('empty-measure-first')" described divider>
          <Switch
            v-model="loopLeadIn"
            accessibilityLabel="Empty measure first"
          />
        </SettingsRow>
        <SettingsRow :row="row('calibrate-sound')" described divider>
          <Label :text="`${delay} ms`" class="practice-settings-delay" />
          <Button
            kind="ghost"
            label="Calibrate"
            @press="emit('calibrate')"
          />
        </SettingsRow>
      </StackLayout>
    </ScrollView>
  </BottomSheet>
</template>

<style>
.practice-settings-delay {
  margin: 0 12;
  font-size: 16;
  color: var(--ink-2);
  vertical-align: center;
}
</style>
