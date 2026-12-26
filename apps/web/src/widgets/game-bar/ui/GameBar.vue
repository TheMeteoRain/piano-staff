<script setup lang="ts">
// The game bar (DESIGN.md, Game bar): close, the drill name over a running
// tally or the question count, then the MIDI keyboard and the question
// timer at the right end. Fixed rounds add the segmented
// progress strip: in the bar on wider shells, under it on phone. On the
// results screen only close and the title show. The `title` slot replaces
// the title's text (the topic switcher); flash cards count cards, not
// questions (`count`).
import { Button } from '@/shared/ui/button'
import { GameTimer } from '@/shared/ui/game-timer'
import { Icon } from '@/shared/ui/icon'

const { count = 'Question' } = defineProps<{
  title: string
  /** plain second line ("Drill finished · 20 questions") */
  subtitle?: string
  /** right answers so far, as "12 correct" */
  tally?: number
  /** the question being asked in a fixed round */
  question?: { n: number; of: number }
  /** what `question` counts: "Question" (default) or "Card" */
  count?: string
  /** one entry per question of a fixed round */
  strip?: ('right' | 'wrong' | 'again' | 'todo')[]
  /** name of the connected MIDI keyboard */
  midi?: string
  timer?: { secondsLeft: number; total: number; frozen: boolean }
  /** a cog at the right end, which opens the drill's settings */
  settings?: boolean
}>()
const emit = defineEmits<{ close: []; settings: [] }>()

const STRIP = {
  right: 'bg-accent',
  wrong: 'bg-warn',
  // a flash card shown a second time, in the Not yet colour
  again: 'bg-warn',
  todo: 'bg-page-line dark:bg-track',
}
</script>

<template>
  <header class="flex flex-col gap-2">
    <div class="flex min-h-11 items-center gap-2.5 @rail/shell:gap-3.5">
      <Button
        kind="icon-plain"
        size="touch"
        icon="x"
        label="Close drill"
        class="-ml-1.5 @sidebar/shell:size-9 pointer-coarse:@sidebar/shell:size-11"
        @press="emit('close')"
      />
      <div class="min-w-0 flex-1 @rail/shell:flex-none">
        <!-- no clipping here, so the topic switcher's touch area reaches
             past the line; the title and the switcher truncate themselves -->
        <h1 class="flex min-w-0 text-title font-bold text-ink">
          <slot name="title"
            ><span class="truncate">{{ title }}</span></slot
          >
        </h1>
        <p class="truncate text-meta text-ink-2">
          <!-- phone: the question count of a fixed round takes the line -->
          <span v-if="question" class="@rail/shell:hidden"
            >{{ count }}
            <span class="font-bold text-ink">{{ question.n }}</span> of
            {{ question.of }}</span
          >
          <span :class="question && 'hidden @rail/shell:inline'">
            <template v-if="tally !== undefined"
              ><span class="font-bold text-ink">{{ tally }}</span>
              correct</template
            >
            <template v-else>{{ subtitle }}</template>
          </span>
        </p>
      </div>

      <!-- fixed rounds on wider shells: the question count over the strip -->
      <div
        v-if="strip && question"
        class="hidden min-w-0 flex-1 items-center justify-center gap-3.5 @rail/shell:flex"
      >
        <span class="shrink-0 text-control font-semibold text-ink"
          >{{ count }} {{ question.n }}
          <span class="font-normal text-ink-2">of {{ question.of }}</span></span
        >
        <span class="flex max-w-[440px] flex-1 gap-1" aria-hidden="true">
          <span
            v-for="(s, i) in strip"
            :key="i"
            :class="['h-0.5 flex-1 rounded-full', STRIP[s]]"
            :data-state="s"
          />
        </span>
      </div>
      <span v-else class="hidden flex-1 @rail/shell:block" />

      <span
        v-if="midi"
        class="hidden h-7 shrink-0 items-center gap-1.5 rounded-control border border-hair bg-card px-2.5 text-meta @rail/shell:inline-flex"
      >
        <span class="font-semibold text-ink">{{ midi }}</span>
        <span class="text-ink-2">connected</span>
        <Icon name="piano" :size="14" class="text-accent" />
      </span>

      <GameTimer
        v-if="timer"
        :seconds-left="timer.secondsLeft"
        :total="timer.total"
        :frozen="timer.frozen"
      />
      <Button
        v-if="settings"
        kind="icon-plain"
        size="touch"
        icon="settings"
        label="Exercise settings"
        class="-mr-1.5 @sidebar/shell:size-9 pointer-coarse:@sidebar/shell:size-11"
        @press="emit('settings')"
      />
    </div>

    <!-- fixed rounds on phone: the strip under the bar -->
    <span v-if="strip" class="flex gap-1 @rail/shell:hidden" aria-hidden="true">
      <span
        v-for="(s, i) in strip"
        :key="i"
        :class="['h-0.5 flex-1 rounded-full', STRIP[s]]"
        :data-state="s"
      />
    </span>
  </header>
</template>
