<script setup lang="ts">
// A topic's modes as a bottom sheet (a phone's Exercises): the name over its line, Play as
// the full-width primary button with the last score, then Flash cards and
// Look up as rows. A topic without Play starts the rows with Flash cards.
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import {
  modeLabel,
  modesInOrder,
  percent,
  sheetName,
  type Drill,
  type DrillResult,
  type ExerciseMode,
} from '@piano-staff/core'
import { topicRoute } from '@/entities/drill'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Icon } from '@/shared/ui/icon'
import { MODE_ICON } from './topic-modes'

const props = defineProps<{
  drill: Drill
  name: string
  line: string
  result?: DrillResult
}>()
const open = defineModel<boolean>('open', { required: true })

const modes = computed(() => modesInOrder(props.drill.id))
const rows = computed(() => modes.value.filter((m) => m !== 'play'))
const rowLine = (mode: ExerciseMode) =>
  mode === 'cards' ? 'No timer, no score' : sheetName(props.drill.id)
</script>

<template>
  <BottomSheet
    v-model:open="open"
    :title="name"
    title-class="mb-0 text-[20px] leading-tight font-bold tracking-[-0.01em]"
  >
    <p class="mt-1 text-control text-ink-2">{{ line }}</p>
    <RouterLink
      v-if="modes.includes('play')"
      :to="topicRoute(drill.id, 'play')"
      class="mt-4 flex h-[52px] items-center gap-2.5 rounded-control bg-accent px-4 text-title font-semibold text-on-accent transition-colors duration-150 active:bg-accent-pressed"
    >
      <Icon name="play" :size="12" fill="currentColor" />
      Play
      <span
        v-if="result"
        class="ml-auto text-control font-medium text-on-accent/85"
        >{{ percent(result) }}% last time</span
      >
    </RouterLink>
    <ul
      :class="[
        'divide-y divide-hair',
        modes.includes('play') ? 'mt-1.5' : 'mt-3',
      ]"
    >
      <li v-for="mode in rows" :key="mode">
        <RouterLink
          :to="topicRoute(drill.id, mode)"
          class="flex h-[60px] items-center gap-3 rounded-control transition-colors duration-150 active:bg-thumb"
        >
          <span
            class="grid size-9 shrink-0 place-items-center rounded-control bg-accent-soft"
          >
            <Icon :name="MODE_ICON[mode]" :size="18" class="text-accent" />
          </span>
          <span class="min-w-0 flex-1">
            <span class="block text-title text-ink">{{ modeLabel(mode) }}</span>
            <span class="block truncate text-meta text-ink-2">{{
              rowLine(mode)
            }}</span>
          </span>
          <Icon name="chevron-right" :size="16" class="shrink-0 text-ink-2" />
        </RouterLink>
      </li>
    </ul>
  </BottomSheet>
</template>
