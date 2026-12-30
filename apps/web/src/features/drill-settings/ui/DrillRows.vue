<script setup lang="ts">
// The settings of drill rounds, in the order Settings lists them: all of
// them there, or with a `kind` those that change that kind of drill.
import { computed } from 'vue'
import { PREFERENCE_RANGES, type DrillKind } from '@piano-staff/core'
import { usePreference } from '@/shared/lib/preferences'
import { SettingNumber, SettingsRow } from '@/shared/ui/settings-row'
import { Switch } from '@/shared/ui/switch'

const { kind } = defineProps<{ kind?: DrillKind }>()
const roundLength = usePreference('roundLength')
const weightMisses = usePreference('weightMisses')
const ownPace = usePreference('ownPace')
const travel = usePreference('noteTravelSeconds')
const wait = usePreference('noteWaitSeconds')
const answerTime = usePreference('noteAnswerSeconds')
const noteSounds = usePreference('noteSounds')
const notes = computed(() => !kind || kind === 'notes')
// Settings keeps the time to answer open: chord drills always have one
const timeless = computed(() => kind === 'notes' && ownPace.value)
</script>

<template>
  <SettingsRow id="round-length">
    <SettingNumber
      v-model="roundLength"
      label="Round length"
      v-bind="PREFERENCE_RANGES.roundLength"
      :step="5"
    />
  </SettingsRow>
  <SettingsRow id="ask-my-misses-more-often">
    <Switch v-model="weightMisses" aria-label="Ask my misses more often" />
  </SettingsRow>
  <template v-if="notes">
    <SettingsRow id="answer-at-your-own-pace">
      <Switch v-model="ownPace" aria-label="Answer at your own pace" />
    </SettingsRow>
    <SettingsRow id="note-travel-time">
      <SettingNumber
        v-model="travel"
        label="Note travel time"
        unit="s"
        v-bind="PREFERENCE_RANGES.noteTravelSeconds"
      />
    </SettingsRow>
    <SettingsRow id="wait-between-notes" :dim="ownPace">
      <SettingNumber
        v-model="wait"
        label="Wait between notes"
        unit="s"
        v-bind="PREFERENCE_RANGES.noteWaitSeconds"
        :disabled="ownPace"
      />
    </SettingsRow>
  </template>
  <SettingsRow id="time-to-answer" :dim="timeless">
    <SettingNumber
      v-model="answerTime"
      label="Time to answer"
      unit="s"
      v-bind="PREFERENCE_RANGES.noteAnswerSeconds"
      :disabled="timeless"
    />
  </SettingsRow>
  <!-- a key signature has no sound -->
  <SettingsRow v-if="kind !== 'keys'" id="note-sounds">
    <Switch v-model="noteSounds" aria-label="Note sounds" />
  </SettingsRow>
</template>
