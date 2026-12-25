<script setup lang="ts">
// A topic's modes as a bottom sheet, as on the web phone: the name over its
// line, Play as the full-width primary button with the last score, then
// Flash cards and Look up as 60pt rows. A topic without Play starts the
// rows with Flash cards. A choice closes the sheet and opens the mode.
import { computed } from 'nativescript-vue'
import {
  modeLabel,
  modesInOrder,
  percent,
  sheetName,
  type Drill,
  type DrillResult,
  type ExerciseMode,
} from '@piano-staff/core'
import { openTopic } from '@/entities/drill'
import { usePressed } from '@/shared/lib/pressed'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Icon, type IconName } from '@/shared/ui/icon'

const props = defineProps<{
  drill: Drill
  name: string
  line: string
  result?: DrillResult
}>()
const open = defineModel<boolean>('open', { required: true })
const { pressed, onTouch } = usePressed()

const ICON: Record<ExerciseMode, IconName> = {
  look: 'book-open',
  cards: 'copy',
  play: 'play',
}
const modes = computed(() => modesInOrder(props.drill.id))
const rows = computed(() => modes.value.filter((m) => m !== 'play'))
const rowLine = (mode: ExerciseMode) =>
  mode === 'cards' ? 'No timer, no score' : sheetName(props.drill.id)

function go(mode: ExerciseMode) {
  open.value = false
  openTopic(props.drill.id, mode)
}
</script>

<template>
  <BottomSheet v-model:open="open">
    <StackLayout>
      <Label :text="name" textWrap="true" class="topic-name" />
      <Label :text="line" textWrap="true" class="topic-line" />
      <GridLayout
        v-if="modes.includes('play')"
        columns="auto, *, auto"
        :class="['topic-play', { 'topic-play-pressed': pressed }]"
        accessible="true"
        accessibilityRole="button"
        :accessibilityLabel="
          result ? `Play, ${percent(result)}% last time` : 'Play'
        "
        @tap="go('play')"
        @touch="onTouch"
      >
        <Icon col="0" name="play" :size="14" class="topic-play-text" />
        <Label col="1" text="Play" class="topic-play-text topic-play-label" />
        <Label
          v-if="result"
          col="2"
          :text="`${percent(result)}% last time`"
          class="topic-play-text topic-play-score"
        />
      </GridLayout>
      <GridLayout
        v-for="(mode, i) in rows"
        :key="mode"
        columns="36, *, auto"
        :class="[
          'topic-row',
          {
            'topic-row-divider': i > 0,
            'topic-row-first': i === 0 && !modes.includes('play'),
          },
        ]"
        accessible="true"
        accessibilityRole="button"
        :accessibilityLabel="modeLabel(mode)"
        @tap="go(mode)"
      >
        <GridLayout col="0" class="topic-row-tile">
          <Icon :name="ICON[mode]" :size="18" class="topic-row-icon" />
        </GridLayout>
        <StackLayout col="1" class="topic-row-text">
          <Label :text="modeLabel(mode)" class="topic-row-label" />
          <Label :text="rowLine(mode)" class="topic-row-meta" />
        </StackLayout>
        <Icon
          col="2"
          name="chevron-right"
          :size="16"
          class="topic-row-chevron"
        />
      </GridLayout>
    </StackLayout>
  </BottomSheet>
</template>

<style>
.topic-name {
  font-family: Figtree-Bold;
  font-size: 20;
  letter-spacing: -0.01;
  color: var(--ink);
}
.topic-line {
  margin-top: 4;
  font-size: 14;
  color: var(--ink-2);
}
.topic-play {
  margin: 16 0 6 0;
  height: 52;
  padding: 0 16;
  border-radius: var(--rounded-control);
  background-color: var(--accent);
}
.topic-play-pressed {
  background-color: var(--accent-pressed);
}
.topic-play-text {
  vertical-align: center;
  color: var(--on-accent);
}
.topic-play-label {
  margin-left: 10;
  font-family: Figtree-SemiBold;
  font-size: 16;
}
.topic-play-score {
  font-family: Figtree-Medium;
  font-size: 14;
  opacity: 0.85;
}
.topic-row {
  height: 60;
}
.topic-row-first {
  margin-top: 12;
}
.topic-row-divider {
  border-top-width: 1;
  border-color: var(--hair);
}
.topic-row-tile {
  width: 36;
  height: 36;
  border-radius: var(--rounded-control);
  background-color: var(--accent-soft);
  vertical-align: center;
}
.topic-row-icon {
  horizontal-align: center;
  vertical-align: center;
  color: var(--accent);
}
.topic-row-text {
  margin-left: 12;
  vertical-align: center;
}
.topic-row-label {
  font-family: Figtree-SemiBold;
  font-size: 16;
  color: var(--ink);
}
.topic-row-meta {
  font-size: 13;
  color: var(--ink-2);
}
.topic-row-chevron {
  vertical-align: center;
  color: var(--ink-2);
}
</style>
