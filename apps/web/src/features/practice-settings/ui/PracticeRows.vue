<script setup lang="ts">
// The settings of playing a score, in Settings › Practice and behind the cog
// of an open score.
import { usePreference } from '@/shared/lib/preferences'
import { SettingsRow } from '@/shared/ui/settings-row'
import { Switch } from '@/shared/ui/switch'

const getReady = usePreference('leadInAfterPause')
const loopLeadIn = usePreference('loopLeadIn')
</script>

<template>
  <SettingsRow id="countdown-after-a-pause">
    <Switch v-model="getReady" aria-label="Countdown after a pause" />
  </SettingsRow>
  <SettingsRow id="empty-measure-first">
    <Switch v-model="loopLeadIn" aria-label="Empty measure first" />
  </SettingsRow>
</template>
