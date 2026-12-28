<script setup lang="ts">
// The note drill's board on the phone: the moving row of notes on white
// paper (answered ones marked right or wrong with their letter as they move
// on, the one asked in a band on the question line, the next three fading
// in from the right), a fixed-height line that asks or says what the answer
// was, seven letter buttons and one octave of the on-screen piano, with the
// connected MIDI keyboard named under it. Held sideways, the staff is on the
// left and the rest on the right.
import { computed } from 'nativescript-vue'
import {
  LETTERS,
  clefOf,
  slotsMei,
  staffPlace,
  type Answer,
  type Drill,
  type GamePhase,
  type MovingNote,
  type Round,
} from '@piano-staff/core'
import { DrillStaff } from '@/entities/drill'
import { useLowScreen } from '@/shared/lib/low-screen'
import { useNotationPaper } from '@/shared/lib/notation-paper'
import { AnswerButton } from '@/shared/ui/answer-button'
import { PianoKeyboard } from '@/shared/ui/piano-keyboard'
import { KeyboardPill } from '@/shared/ui/keyboard-pill'
import MovingNotes from './MovingNotes.vue'

const props = defineProps<{
  drill: Drill
  round: Round
  phase: GamePhase
  last?: Answer
  streak: number
  /** the game's moving notes, read on every frame */
  moving: (ahead: number) => MovingNote[]
  /** answering at your own pace: the last answer shows until the next */
  ownPace: boolean
  /** name of the connected MIDI keyboard */
  midi?: string
}>()
const { paperClass } = useNotationPaper()
const low = useLowScreen()
// the part under the staff, or beside it
const at = (row: number) => ({ row: low.value ? row - 1 : row, col: low.value ? 1 : 0 })
const emit = defineEmits<{ answer: [given: string] }>()

const AHEAD = 3
// the staff, engraved once: only the notes move on it
const staff = slotsMei(props.drill.id, AHEAD + 2)
// the last answer shows while it holds and while the notes move on
const answered = computed(
  () => !!props.last && (props.ownPace || props.phase !== 'asking'),
)
const shown = computed(() => {
  void props.last
  return answered.value ? props.last!.item : props.round.current()!.item
})
const place = computed(() =>
  staffPlace(shown.value, clefOf(props.drill.id, shown.value)),
)
const letterOf = (given: string) =>
  given.replace(/-?\d+$/, '').replace('#', '♯')
// the key played, with its octave when only the octave was wrong (a MIDI
// keyboard answers with the exact key)
const playedName = (given: string) =>
  letterOf(given) === shown.value[0] ? given : letterOf(given)

// letter buttons: the pressed one wrong, the right one correct (or revealed
// after a miss); the others stay as they are
function letterState(letter: string) {
  if (!answered.value) return 'default'
  if (shown.value[0] === letter)
    return props.last!.correct ? 'correct' : 'revealed'
  if (props.last!.given && letterOf(props.last!.given) === letter)
    return 'wrong'
  return 'default'
}
const keys = computed(() => {
  if (!answered.value) return {}
  const given = props.last!.given
  const states: Record<string, 'correct' | 'wrong'> = {}
  if (given && !props.last!.correct)
    states[`${given.replace(/-?\d+$/, '')}4`] = 'wrong'
  states[`${shown.value[0]}4`] = 'correct'
  return states
})
const feedbackClass = computed(() =>
  props.last?.correct ? 'feedback-right' : 'feedback-wrong',
)
const feedbackEnd = computed(() => {
  const last = props.last!
  if (last.correct)
    return props.streak > 1 ? `• ${props.streak} in a row` : 'right'
  return last.given ? `you played ${playedName(last.given)}` : 'time ran out'
})
// the line under the staff as three spans that only change text
const feedback = computed(() =>
  answered.value
    ? [shown.value, `  ${place.value}   |   `, feedbackEnd.value]
    : ['', 'Name the note on the line', ''],
)
// the game decides whether a press counts (not while the notes move on)
const answer = (given: string) => emit('answer', given)
</script>

<template>
  <GridLayout
    :rows="low ? 'auto, auto, *, auto' : '*, auto, auto, auto, auto'"
    :columns="low ? '*, *' : '*'"
    :class="['note-board', { 'note-board-low': low }]"
  >
    <!-- the staff: white paper unless Match theme is chosen (The White Paper Rule) -->
    <GridLayout
      row="0"
      :rowSpan="low ? 4 : 1"
      :class="['drill-card', paperClass]"
      accessible="true"
      :accessibilityLabel="
        answered
          ? `${shown}, ${place}`
          : 'The note to name is on the question line'
      "
    >
      <DrillStaff :mei="staff" class="drill-card-staff">
        <template #under="{ positions, size }">
          <StackLayout
            v-if="positions.n1"
            :left="positions.n1.x - 31"
            :top="-24"
            width="62"
            :height="size.height + 48"
            :class="[
              'band',
              phase === 'answered' && !last!.correct
                ? 'band-wrong'
                : 'band-right',
            ]"
          />
        </template>
        <template #default="{ positions, size }">
          <MovingNotes
            :drill="drill.id"
            :ahead="AHEAD"
            :row="moving"
            :positions="positions"
            :size="size"
          />
        </template>
      </DrillStaff>
    </GridLayout>

    <!-- fixed height, so feedback never moves the buttons -->
    <Label v-bind="at(1)" class="feedback">
      <FormattedString>
        <Span :text="feedback[0]" :class="['feedback-item', feedbackClass]" />
        <Span :text="feedback[1]" />
        <Span
          :text="feedback[2]"
          :class="{
            'feedback-streak': answered && last!.correct && streak > 1,
          }"
        />
      </FormattedString>
    </Label>

    <GridLayout
      v-bind="at(2)"
      columns="*, *, *, *, *, *, *"
      class="letters"
      accessibilityLabel="Answers"
    >
      <AnswerButton
        v-for="(letter, i) in LETTERS"
        :key="letter"
        :col="i"
        :label="letter"
        :state="letterState(letter)"
        class="letter"
        @press="answer(letter)"
      />
    </GridLayout>

    <PianoKeyboard
      v-bind="at(3)"
      from="C4"
      to="B4"
      :keys="keys"
      class="note-piano"
      @press="answer"
    />
    <KeyboardPill v-if="midi" v-bind="at(4)" :name="midi" class="note-midi" />
  </GridLayout>
</template>

<style>
.note-board {
  padding: 0 16;
}
.drill-card {
  margin-top: 12;
  padding: 48 0;
  border-radius: var(--rounded-card);
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-rest);
}
.band {
  border-radius: var(--rounded-sm);
}
.band-right {
  background-color: var(--accent-soft);
}
.band-wrong {
  background-color: var(--warn-mark);
}
.pill {
  padding: 5 0;
  border-radius: var(--rounded-sm);
  text-align: center;
  font-family: Figtree-Bold;
  font-size: 14;
  color: var(--on-accent);
}
.pill-right {
  background-color: var(--accent);
}
.pill-wrong {
  background-color: var(--warn);
}
.feedback {
  height: 28;
  margin-top: 8;
  text-align: center;
  font-size: 15;
  color: var(--ink-2);
}
.feedback-item {
  font-family: Figtree-Bold;
}
.feedback-right,
.feedback-streak {
  color: var(--accent);
}
.feedback-wrong {
  color: var(--warn);
}
.letters {
  margin-top: 8;
}
.letter {
  height: 54;
  margin: 0 3;
}
.note-midi {
  margin-top: 14;
}
.note-piano {
  height: 95;
  margin-top: 12;
}
.note-board-low .drill-card {
  margin-right: 20;
}
.note-board-low .note-piano {
  height: auto;
}
</style>
