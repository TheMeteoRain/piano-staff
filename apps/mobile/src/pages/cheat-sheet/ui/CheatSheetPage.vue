<script setup lang="ts">
// A cheat sheet over Exercises, as on the web phone (FEATURES.md › Cheat
// sheets): the back link to Exercises, the sheet's title and line, then the
// sheet itself; the tab bar stays. The notes sheet's title names the staff
// it shows (the one of the topic it was opened for, then the one chosen).
import { computed, type Component } from 'nativescript-vue'
import { cheatSheet, isTopic, type DrillId } from '@piano-staff/core'
import { fullScreen, goBack } from '@/shared/lib/navigation'
import { usePreference } from '@/shared/lib/preferences'
import { NavBar } from '@/shared/ui/nav-bar'
import { ScreenTitle } from '@/shared/ui/screen-title'
import { TopicSwitcher } from '@/widgets/topic-switcher'
import ChordsScales from './ChordsScales.vue'
import CircleOfFifths from './CircleOfFifths.vue'
import KeySignatures from './KeySignatures.vue'
import NotesOnStaff from './NotesOnStaff.vue'

const props = defineProps<{ sheet: string; topic?: string }>()

const SHEETS: Record<string, Component> = {
  'key-signatures': KeySignatures,
  'circle-of-fifths': CircleOfFifths,
  'chords-and-scales': ChordsScales,
  'notes-on-the-staff': NotesOnStaff,
}
// the notes sheet's phone title names its staff
const PHONE_TITLE = {
  treble: 'Treble staff notes',
  bass: 'Bass staff notes',
  both: 'Grand staff notes',
}

const sheet = cheatSheet(props.sheet)!
const shown = usePreference('notesSheetStaff')
const title = computed(() =>
  sheet.id === 'notes-on-the-staff' ? PHONE_TITLE[shown.value] : sheet.name,
)
// a topic's Look up titles itself with the topic switcher, on its topic
const STAFF_TOPIC = {
  treble: 'notes-treble',
  bass: 'notes-bass',
  both: 'notes-mixed',
} as const
const switcher = computed<DrillId | undefined>(() => {
  if (sheet.id === 'notes-on-the-staff') return STAFF_TOPIC[shown.value]
  if (sheet.id !== 'key-signatures') return undefined
  return props.topic?.startsWith('keys') && isTopic(props.topic)
    ? (props.topic as DrillId)
    : 'keys-mixed'
})
const staff = computed(() =>
  props.topic?.startsWith('notes') && isTopic(props.topic)
    ? (props.topic as DrillId)
    : undefined,
)
</script>

<template>
  <Page actionBarHidden="true" @navigatedTo="fullScreen = false">
    <GridLayout rows="auto, *">
      <NavBar row="0" back="Exercises" @back="goBack('exercises')" />
      <ScrollView row="1">
        <StackLayout class="sheet-page">
          <TopicSwitcher
            v-if="switcher"
            :topic="switcher"
            mode="look"
            :text="title"
            titleClass="display"
          />
          <ScreenTitle v-else :text="title" />
          <Label v-if="sheet.summary" :text="sheet.summary" textWrap="true" class="sheet-summary" />
          <component :is="SHEETS[sheet.id]" :topic="staff" class="sheet-body" />
        </StackLayout>
      </ScrollView>
    </GridLayout>
  </Page>
</template>

<style>
.sheet-page {
  padding: 0 16 24 16;
}
.sheet-summary {
  margin-top: 8;
  font-size: 15;
  color: var(--ink-2);
}
.sheet-body {
  margin-top: 24;
}
</style>
