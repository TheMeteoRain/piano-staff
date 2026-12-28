<script setup lang="ts">
// A cheat sheet in Exercises (FEATURES.md › Cheat sheets): a back link to
// Exercises (44px tall on touch, 5px above the title so the topic
// switcher's touch area stays clear of it), the sheet's title and line, then the sheet itself. A topic's
// Look up sheet (Key signatures, Notes on the staff) titles itself with the
// topic switcher, on the topic it was opened for (`?topic=`).
import { computed, watch, type Component } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import { cheatSheet, isTopic, type DrillId } from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { Icon } from '@/shared/ui/icon'
import { TopicSwitcher } from '@/widgets/topic-switcher'
import ChordsScales from './ChordsScales.vue'
import CircleOfFifths from './CircleOfFifths.vue'
import KeySignatures from './KeySignatures.vue'
import NotesOnStaff from './NotesOnStaff.vue'

const SHEETS: Record<string, Component> = {
  'key-signatures': KeySignatures,
  'circle-of-fifths': CircleOfFifths,
  'chords-and-scales': ChordsScales,
  'notes-on-the-staff': NotesOnStaff,
}

// the notes sheet's shorter title on phone names its staff
const PHONE_TITLE: Record<string, string> = {
  'notes-treble': 'Treble staff notes',
  'notes-bass': 'Bass staff notes',
  'notes-mixed': 'Grand staff notes',
}

const route = useRoute()
// the route lets only known sheets in
const sheet = computed(() => cheatSheet(String(route.params.sheet))!)
const { countUsage } = useAdapters()
watch(
  () => sheet.value?.id,
  (id) => id && countUsage('cheat-sheet-opened', id),
  { immediate: true },
)
const phoneTitle = computed(() =>
  sheet.value.id === 'notes-on-the-staff'
    ? PHONE_TITLE[String(route.query.topic)]
    : undefined,
)
const topic = computed(() => {
  const asked = String(route.query.topic)
  if (sheet.value.id === 'key-signatures')
    return (asked.startsWith('keys') && isTopic(asked)
      ? asked
      : 'keys-mixed') as DrillId
  if (sheet.value.id === 'notes-on-the-staff')
    return (asked.startsWith('notes') && isTopic(asked)
      ? asked
      : 'notes-treble') as DrillId
  return undefined
})
</script>

<template>
  <!-- the staff takes the page's width; the other sheets read best narrower -->
  <div
    :class="[
      'flex flex-col pb-4',
      sheet.id !== 'notes-on-the-staff' && 'max-w-[892px]',
    ]"
  >
    <!-- a phone held sideways: the title beside the way back -->
    <header :class="!sheet.summary && 'low:flex low:items-center low:gap-4'">
      <RouterLink
        :to="{ name: 'exercises' }"
        class="-ml-1 flex h-11 w-fit items-center gap-0.5 rounded-control pr-2 text-control font-semibold text-accent @rail/shell:h-6 pointer-coarse:@rail/shell:h-11"
      >
        <Icon name="chevron-left" :size="16" />
        Exercises
      </RouterLink>
      <h1 class="text-display @rail/shell:mt-0.5 pointer-coarse:mt-[5px] pointer-coarse:@rail/shell:mt-[5px]">
        <TopicSwitcher v-if="topic" :topic="topic" mode="look">
          <template v-if="phoneTitle">
            <span class="@rail/shell:hidden">{{ phoneTitle }}</span>
            <span class="hidden @rail/shell:inline">{{ sheet.name }}</span>
          </template>
          <template v-else>{{ sheet.name }}</template>
        </TopicSwitcher>
        <template v-else>{{ sheet.name }}</template>
      </h1>
      <p v-if="sheet.summary" class="mt-2 text-body text-balance text-ink-2">{{ sheet.summary }}</p>
    </header>
    <component :is="SHEETS[sheet.id]" class="mt-6 low:mt-3" />
  </div>
</template>
