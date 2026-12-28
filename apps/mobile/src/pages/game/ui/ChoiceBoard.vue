<script setup lang="ts">
// The choice board of the key-signature and chord drills on the phone: the
// question, the staff on white paper (Settings › Music in dark mode), four answers in a 2×2 grid and a
// fixed-height line under them: the tally while asking, then the right
// answer with what it is made of, and the connected MIDI keyboard's name.
// Held sideways, the staff is on the left and the rest on the right.
import { computed } from 'nativescript-vue'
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
import { useLowScreen } from '@/shared/lib/low-screen'
import { useNotationPaper } from '@/shared/lib/notation-paper'
import { AnswerButton } from '@/shared/ui/answer-button'
import { KeyboardPill } from '@/shared/ui/keyboard-pill'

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
const { paperClass } = useNotationPaper()
const low = useLowScreen()
const col = computed(() => (low.value ? 1 : 0))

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
const made = computed(() =>
  props.drill.kind === 'keys'
    ? keyAccidentals(majorKey(question.value.item)) || 'no sharps or flats'
    : itemDetail(props.drill.id, question.value.item),
)
// the line under the answers as three spans that only change text
const footer = computed(() => {
  if (!answered.value)
    return [
      '',
      String(props.correct),
      ' correct',
    ]
  return [
    props.last!.correct ? '' : 'It was ',
    itemLabel(props.drill.id, question.value.item),
    ` · ${made.value}`,
  ]
})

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
  <GridLayout
    :rows="low ? '*, auto, auto, *' : 'auto, *, auto, auto, auto'"
    :columns="low ? '*, *' : '*'"
    :class="['choice-board', { 'choice-board-low': low }]"
  >
    <Label
      row="0"
      :col="col"
      :text="drill.kind === 'keys' ? 'Which major key?' : 'Which chord?'"
      class="choice-prompt"
    />
    <GridLayout
      :row="low ? 0 : 1"
      :rowSpan="low ? 4 : 1"
      :class="['choice-card', paperClass]"
      accessible="true"
      :accessibilityLabel="
        answered
          ? `${itemLabel(drill.id, question.item)}: ${made}`
          : drill.kind === 'keys'
            ? 'A key signature'
            : 'A chord'
      "
    >
      <DrillStaff :mei="mei" />
    </GridLayout>
    <GridLayout
      :row="low ? 1 : 2"
      :col="col"
      columns="*, *"
      rows="auto, auto"
      class="choices"
      accessibilityLabel="Answers"
    >
      <AnswerButton
        v-for="(choice, i) in question.choices"
        :key="choice"
        :row="Math.floor(i / 2)"
        :col="i % 2"
        :label="choiceLabel(drill.id, choice)"
        :state="state(choice)"
        class="choice"
        @press="answer(choice)"
      />
    </GridLayout>
    <Label :row="low ? 2 : 3" :col="col" class="choice-footer">
      <FormattedString>
        <Span :text="footer[0]" />
        <Span :text="footer[1]" class="choice-footer-strong" />
        <Span :text="footer[2]" />
      </FormattedString>
    </Label>
    <KeyboardPill
      v-if="midi"
      :row="low ? 3 : 4"
      :col="col"
      :name="midi"
      class="choice-midi"
    />
  </GridLayout>
</template>

<style>
.choice-board {
  padding: 0 16;
}
.choice-prompt {
  margin-top: 16;
  text-align: center;
  font-family: Figtree-Medium;
  font-size: 17;
  color: var(--ink-2);
}
.choice-card {
  margin-top: 12;
  padding: 24 20;
  border-radius: var(--rounded-card);
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-rest);
}
.choices {
  margin-top: 16;
}
.choice {
  height: 66;
  margin: 5;
}
.choice .answer-label {
  font-size: 20;
}
.choice-footer {
  height: 28;
  margin-top: 12;
  text-align: center;
  font-size: 14;
  color: var(--ink-2);
}
.choice-board-low .choice-card {
  margin-right: 20;
}
.choice-board-low .choice-prompt {
  vertical-align: bottom;
}
.choice-midi {
  vertical-align: top;
  margin: 8 0;
}
.choice-footer-strong {
  font-family: Figtree-Bold;
  color: var(--ink);
}
</style>
