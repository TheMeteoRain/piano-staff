<script setup lang="ts">
// A topic on the Exercises card: its notation on paper (white in dark mode
// unless it matches the theme), the name with the last score
// (Play's, ember under 80%), and when that was, or what the topic covers
// before the first round. The `suggested` one sits on the accent wash and
// says so. The tile is one button that opens a menu of the topic's modes
// (TopicMenu); a topic with one mode (Theory's Chords) starts it.
import { RouterLink } from 'vue-router'
import { DropdownMenuTrigger } from 'reka-ui'
import {
  modesInOrder,
  percent,
  playedLabel,
  type Drill,
  type DrillResult,
} from '@piano-staff/core'
import { DrillThumbnail, topicRoute } from '@/entities/drill'
import TopicMenu from './TopicMenu.vue'

const props = defineProps<{
  drill: Drill
  /** the tile's name: "Treble clef", "Sharps" */
  name: string
  result?: DrillResult
  suggested?: boolean
}>()
const modes = modesInOrder(props.drill.id)
</script>

<template>
  <TopicMenu :drill="drill" :result="result">
    <component
      :is="modes.length > 1 ? DropdownMenuTrigger : RouterLink"
      :to="modes.length > 1 ? undefined : topicRoute(drill.id, modes[0]!)"
      :aria-label="name"
      :aria-description="[suggested && 'Suggested next', result && `${percent(result)}%, ${playedLabel(result.finishedAt)}`].filter(Boolean).join('. ') || undefined"
      :class="suggested ? 'bg-accent-soft' : 'pointer-fine:hover:bg-accent-soft'"
      class="flex w-full min-w-0 cursor-pointer flex-col rounded-control p-2 text-left transition-colors duration-150 data-[state=open]:outline-2 data-[state=open]:-outline-offset-2 data-[state=open]:outline-accent"
    >
      <DrillThumbnail
        :drill="drill.id"
        class="h-[74px] w-full border-0! bg-(--tile-paper)! [--staff-space:5.4px]"
      />
      <span class="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-2">
        <span class="min-w-0 text-title break-words text-ink">{{ name }}</span>
        <span
          v-if="result"
          class="text-control font-bold"
          :class="percent(result) < 80 ? 'text-warn' : 'text-ink'"
          >{{ percent(result) }}%</span
        >
      </span>
      <span
        class="text-meta break-words"
        :class="suggested ? 'font-semibold text-accent' : 'text-ink-2'"
        >{{ suggested ? 'Suggested next' : result ? playedLabel(result.finishedAt) : drill.description }}</span
      >
    </component>
  </TopicMenu>
</template>
