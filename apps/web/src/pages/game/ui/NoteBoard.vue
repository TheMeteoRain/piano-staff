<script setup lang="ts">
// The note drill's board: the moving row of notes on white paper (answered
// ones marked right or wrong with their letter as they move on, the one
// asked in a band on the question line, the next ones fading in from the
// right), a fixed-height line that asks or says what the answer was, seven
// letter buttons and the on-screen piano. On phone the connected MIDI
// keyboard shows under the piano, on wider shells a typing hint sits over it.
// On a phone held sideways the staff is on the left and the rest on the right.
import { computed } from 'vue'
import {
  LETTERS,
  clefOf,
  staffPlace,
  type Answer,
  type Drill,
  type GamePhase,
  type MovingNote,
  type Round,
} from '@piano-staff/core'
import { RAIL_WIDTH, useLowScreen, useShellWidth } from '@/shared/lib/shell'
import { AnswerButton } from '@/shared/ui/answer-button'
import { Icon } from '@/shared/ui/icon'
import { PianoKeyboard } from '@/shared/ui/piano-keyboard'
import MovingNotes from './MovingNotes.vue'

const props = defineProps<{
  drill: Drill
  round: Round
  phase: GamePhase
  last?: Answer
  streak: number
  /** the game's moving notes, read on every frame */
  row: (ahead: number) => MovingNote[]
  /** answering at your own pace: the last answer shows until the next */
  ownPace: boolean
  /** name of the connected MIDI keyboard */
  midi?: string
  /** the learner has a MIDI keyboard turned on in Settings */
  midiUsed: boolean
}>()
const emit = defineEmits<{ answer: [given: string] }>()

const shellWidth = useShellWidth()
const low = useLowScreen()
const wide = computed(() => shellWidth.value >= RAIL_WIDTH && !low.value)
// the last answer shows while it holds and while the notes move on
const answered = computed(
  () => !!props.last && (props.ownPace || props.phase !== 'asking'),
)

// the note the feedback is about: the one just answered, or the one asked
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
  const right = shown.value[0] === letter
  if (right) return props.last!.correct ? 'correct' : 'revealed'
  if (props.last!.given && letterOf(props.last!.given) === letter)
    return 'wrong'
  return 'default'
}

const range = computed(() =>
  wide.value ? { from: 'C3', to: 'B4' } : { from: 'C4', to: 'B4' },
)
// the keys to tint: the one played when it was wrong, and the right letter
// in the octave played (the lowest octave when answered by a button), or in
// its own octave when only the octave was wrong
const keys = computed(() => {
  if (!answered.value) return {}
  const given = props.last!.given
  const lowest = Number(range.value.from.slice(-1))
  const highest = Number(range.value.to.slice(-1))
  const played = given?.match(/^([A-G]#?)(\d+)$/)
  const octave = Number(played?.[2] ?? lowest)
  const at = octave >= lowest && octave <= highest ? octave : lowest
  const own = Number(shown.value.slice(-1))
  const rightAt =
    played?.[1] === shown.value[0] && own >= lowest && own <= highest ? own : at
  const states: Record<string, 'correct' | 'wrong'> = {}
  states[`${shown.value[0]}${rightAt}`] = 'correct'
  if (given && !props.last!.correct)
    states[`${played?.[1] ?? given}${at}`] = 'wrong'
  return states
})

// the game decides whether a press counts (not while the notes move on)
const answer = (given: string) => emit('answer', given)
</script>

<template>
  <div
    class="flex flex-col low:grid low:grid-cols-2 low:grid-rows-[auto_auto_minmax(0,1fr)_auto] low:gap-x-5"
  >
    <!-- the staff: white paper in every theme (The White Paper Rule) -->
    <div
      class="paper grid min-h-0 flex-1 place-items-center overflow-hidden rounded-card border border-hair bg-card py-12 shadow-rest [container-type:size] low:col-start-1 low:row-span-full low:py-8!"
    >
      <MovingNotes
        :key="String(wide)"
        :drill="drill.id"
        :ahead="wide ? 6 : 3"
        :wide="wide"
        :row="row"
        role="img"
        :aria-label="
          answered
            ? `${shown}, ${place}`
            : 'The note to name is on the question line'
        "
      >
        <!-- the question line's band sits under the notes -->
        <template #under="{ line, band }">
          <div
            v-if="line !== undefined && band"
            :class="[
              'absolute -translate-x-1/2 rounded-sm transition-colors duration-150',
              wide ? 'w-[82px]' : 'w-[62px]',
              phase === 'answered' && !last!.correct
                ? 'bg-warn-mark'
                : 'bg-accent-soft',
            ]"
            :style="{
              left: `${line * 100}%`,
              top: `${band.top * 100}%`,
              bottom: `${(1 - band.bottom) * 100}%`,
            }"
            aria-hidden="true"
          >
            <span
              class="absolute inset-y-2 left-1/2 border-l border-dashed border-hair-strong"
            />
          </div>
        </template>
      </MovingNotes>
    </div>

    <!-- fixed height, so feedback never moves the buttons -->
    <p
      class="mt-2 flex h-7 shrink-0 items-center justify-center gap-2.5 text-body text-ink-2 @rail/shell:mt-3.5 @rail/shell:font-medium low:mt-0!"
      aria-live="polite"
    >
      <template v-if="!answered">Name the note on the line</template>
      <template v-else>
        <span
          ><span
            :class="['font-bold', last!.correct ? 'text-accent' : 'text-warn']"
            >{{ shown }}</span
          >
          {{ place }}</span
        >
        <span class="h-4 w-px bg-hair-strong" aria-hidden="true" />
        <span
          v-if="last!.correct && streak > 1"
          class="font-semibold text-accent"
          >• {{ streak }} in a row</span
        >
        <span v-else-if="last!.correct">right</span>
        <span v-else-if="last!.given"
          >you played {{ playedName(last!.given) }}</span
        >
        <span v-else>time ran out</span>
      </template>
    </p>

    <div
      role="group"
      aria-label="Answers"
      class="mt-2 grid shrink-0 grid-cols-7 gap-1.5 @rail/shell:mt-3.5 @rail/shell:flex @rail/shell:justify-center @rail/shell:gap-3 low:mt-2! low:grid! low:gap-1.5!"
    >
      <AnswerButton
        v-for="letter in LETTERS"
        :key="letter"
        :label="letter"
        :state="letterState(letter)"
        class="h-[54px]! min-w-0! px-0! @rail/shell:h-[62px]! @rail/shell:w-[78px] @rail/shell:text-[22px]! low:h-[54px]! low:w-auto! low:text-[21px]!"
        @click="answer(letter)"
      />
    </div>

    <p
      class="mt-2.5 hidden shrink-0 items-center justify-center gap-1.5 text-meta text-ink-2 pointer-fine:@rail/shell:flex low:hidden!"
    >
      <Icon name="keyboard" :size="16" />
      Type C, D, E, F, G, A or B · tap a key below<template
        v-if="midiUsed"
      >
        · or play your MIDI keyboard</template
      >
    </p>

    <PianoKeyboard
      :from="range.from"
      :to="range.to"
      :keys="keys"
      class="mt-3 h-[95px]! shrink-0 border-t border-piano-key-edge @rail/shell:mt-5 @rail/shell:h-[140px]! low:mt-3! low:h-full! low:max-h-[180px]"
      @press="answer"
    />

    <div v-if="midi" class="mt-3.5 flex justify-center @rail/shell:hidden">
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
