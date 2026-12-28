<script setup lang="ts">
// The choice board of the key-signature and chord drills: the question,
// the staff on white paper, four answers (a row on wider shells, 2×2 on
// phone) and a fixed-height line under them: the tally while asking, then
// the right answer with what it is made of. On phone a connected MIDI
// keyboard is named under it. On a phone held sideways the staff is on the
// left and the question and answers are on the right.
import { computed } from 'vue'
import {
  chordMei,
  choiceLabel,
  itemDetail,
  itemLabel,
  keyAccidentals,
  keySignatureMei,
  majorKey,
  type Answer,
  type Drill,
  type GamePhase,
  type Round,
} from '@piano-staff/core'
import { DrillStaff } from '@/entities/drill'
import { AnswerButton } from '@/shared/ui/answer-button'
import { Icon } from '@/shared/ui/icon'

const props = defineProps<{
  drill: Drill
  round: Round
  phase: GamePhase
  last?: Answer
  correct: number
  /** name of the connected MIDI keyboard */
  midi?: string
}>()
const emit = defineEmits<{ answer: [given: string] }>()

const answered = computed(() => props.phase === 'answered')
// the question shown: the one asked, or the one just answered
const question = computed(() => {
  void props.last
  return answered.value ? props.round.lastAsked()! : props.round.current()!
})

const mei = computed(() =>
  props.drill.kind === 'keys'
    ? keySignatureMei(question.value.item)
    : chordMei(question.value.item),
)
const prompt = computed(() =>
  props.drill.kind === 'keys' ? 'Which major key?' : 'Which chord?',
)
const made = computed(() =>
  props.drill.kind === 'keys'
    ? keyAccidentals(majorKey(question.value.item)) || 'no sharps or flats'
    : itemDetail(props.drill.id, question.value.item),
)

function state(choice: string) {
  if (!answered.value) return 'default'
  if (choice === question.value.item)
    return props.last!.correct ? 'correct' : 'revealed'
  if (choice === props.last!.given) return 'wrong'
  return 'default'
}
const answer = (choice: string) => {
  if (!answered.value) emit('answer', choice)
}
</script>

<template>
  <div
    class="flex flex-col items-center low:grid low:grid-cols-2 low:grid-rows-[1fr_auto_auto_1fr] low:gap-x-5"
  >
    <p
      class="text-body font-medium text-ink-2 @rail/shell:mt-8 @rail/shell:text-[17px] low:col-start-2 low:mt-0! low:self-end low:justify-self-center"
    >
      {{ prompt }}
    </p>
    <div
      class="paper relative mt-3 min-h-0 w-full flex-1 overflow-hidden rounded-card border border-hair bg-card shadow-rest @rail/shell:max-h-[376px] @rail/shell:max-w-[836px] low:col-start-1 low:row-span-full low:row-start-1 low:mt-0! low:h-full low:max-h-none!"
    >
      <!-- the staff trimmed to the clef's height, as large as the card
           allows with room around it -->
      <div class="absolute inset-x-6 inset-y-[18%]">
        <DrillStaff
          :mei="mei"
          fit="box"
          class="size-full [&_.drill-staff>svg]:max-h-full"
          role="img"
          :aria-label="
            answered
              ? `${itemLabel(drill.id, question.item)}: ${made}`
              : drill.kind === 'keys'
                ? 'A key signature'
                : 'A chord'
          "
        />
      </div>
    </div>

    <div
      role="group"
      aria-label="Answers"
      class="mt-6 grid w-full grid-cols-2 gap-3.5 @rail/shell:max-w-[836px] @rail/shell:grid-cols-4 low:col-start-2 low:mt-4! low:grid-cols-2!"
    >
      <AnswerButton
        v-for="(choice, i) in question.choices"
        :key="choice"
        :label="choiceLabel(drill.id, choice)"
        :state="state(choice)"
        :aria-keyshortcuts="String(i + 1)"
        class="h-[66px]! text-[20px]! @rail/shell:h-[76px]! @rail/shell:text-[24px]! low:h-[66px]! low:text-[20px]!"
        @click="answer(choice)"
      />
    </div>

    <!-- fixed height, so feedback never moves the layout -->
    <p
      class="mt-5 flex h-7 shrink-0 items-center justify-center gap-4 text-control text-ink-2 low:col-start-2 low:mt-4!"
      aria-live="polite"
    >
      <template v-if="!answered">
        <span
          ><span class="font-bold text-ink">{{ correct }}</span> correct</span
        >
      </template>
      <span v-else>
        <template v-if="!last!.correct">It was </template>
        <span class="font-bold text-ink">{{
          itemLabel(drill.id, question.item)
        }}</span>
        · {{ made }}
      </span>
    </p>

    <div v-if="midi" class="mt-2 flex justify-center @rail/shell:hidden low:col-start-2">
      <span
        class="inline-flex h-7 items-center gap-1.5 rounded-control border border-hair bg-card px-2.5 text-meta"
      >
        <span class="font-semibold text-ink">{{ midi }}</span>
        <span class="text-ink-2">connected</span>
        <Icon name="piano" :size="14" class="text-accent" />
      </span>
    </div>
  </div>
</template>
