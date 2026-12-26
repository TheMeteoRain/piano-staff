<script setup lang="ts">
// The game bar (DESIGN.md, Game bar): close, the drill name over the
// question count of a fixed round or a running tally, then the question
// timer and the cog that opens the drill's settings (`settings`). Fixed rounds add the segmented progress
// strip under the bar. On results only close and the title show; flash
// cards count cards, not questions (`count`). The `title` slot replaces the
// title (the topic switcher).
import { computed } from 'nativescript-vue'
import { Button } from '@/shared/ui/button'
import { GameTimer } from '@/shared/ui/game-timer'

const props = defineProps<{
  title: string
  subtitle?: string
  /** right answers so far, as "12 correct" */
  tally?: number
  /** the question being asked in a fixed round */
  question?: { n: number; of: number }
  /** what `question` counts: "Question" (default) or "Card" */
  count?: string
  /** one entry per question of a fixed round */
  strip?: ('right' | 'wrong' | 'again' | 'todo')[]
  timer?: { secondsLeft: number; total: number; frozen: boolean }
  settings?: boolean
}>()
const emit = defineEmits<{ close: []; settings: [] }>()

// the second line as plain, bold, plain text (one FormattedString whose
// spans only change text, which NativeScript updates in place)
const sub = computed(() => {
  if (props.question)
    return [
      `${props.count ?? 'Question'} `,
      String(props.question.n),
      ` of ${props.question.of}`,
    ]
  if (props.tally !== undefined) return ['', String(props.tally), ' correct']
  return [props.subtitle ?? '', '', '']
})
</script>

<template>
  <StackLayout class="game-bar">
    <GridLayout columns="44, *, auto, auto" class="game-bar-row">
      <Button
        col="0"
        kind="icon-plain"
        size="touch"
        icon="x"
        label="Close drill"
        @press="emit('close')"
      />
      <StackLayout col="1" class="game-bar-title">
        <slot name="title">
          <Label :text="title" class="game-bar-name" />
        </slot>
        <Label class="game-bar-sub">
          <FormattedString>
            <Span :text="sub[0]" />
            <Span :text="sub[1]" class="game-bar-strong" />
            <Span :text="sub[2]" />
          </FormattedString>
        </Label>
      </StackLayout>
      <GameTimer
        v-if="timer"
        col="2"
        :secondsLeft="timer.secondsLeft"
        :total="timer.total"
        :frozen="timer.frozen"
        class="game-bar-timer"
      />
      <Button
        v-if="settings"
        col="3"
        kind="icon-plain"
        size="touch"
        icon="settings"
        label="Exercise settings"
        @press="emit('settings')"
      />
    </GridLayout>
    <GridLayout
      v-if="strip"
      :columns="strip.map(() => '*').join(', ')"
      class="game-strip"
      accessibilityHidden="true"
    >
      <StackLayout
        v-for="(s, i) in strip"
        :key="i"
        :col="i"
        :class="['game-strip-step', `game-strip-${s}`]"
      />
    </GridLayout>
  </StackLayout>
</template>

<style>
.game-bar {
  padding: 4 10 0 10;
}
.game-bar-row {
  height: 48;
}
.game-bar-title {
  margin-left: 10;
  vertical-align: center;
}
.game-bar-name {
  font-family: Figtree-Bold;
  font-size: 16;
  color: var(--ink);
}
.game-bar-sub {
  font-size: 13;
  color: var(--ink-2);
  vertical-align: center;
}
.game-bar-strong {
  font-family: Figtree-Bold;
  color: var(--ink);
}
.game-bar-timer {
  vertical-align: center;
}
.game-strip {
  margin: 6 6 0 6;
  height: 2;
}
.game-strip-step {
  margin: 0 2;
  border-radius: 1;
  background-color: var(--track);
}
.game-strip-right {
  background-color: var(--accent);
}
.game-strip-wrong,
.game-strip-again {
  background-color: var(--warn);
}
</style>
