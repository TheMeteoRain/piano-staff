<script setup lang="ts">
// A drill, full screen: the game bar over the note board (note drills) or
// the choice board (keys and chords). Answers come from the buttons, the
// on-screen piano, the computer keyboard (letters for notes, 1–4 for
// choices) and a MIDI keyboard (notes and chords); Escape closes the drill.
// With Note sounds on, an answer strikes the note or chord asked. When the
// round is over its result is stored and the results screen replaces this
// one.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  drill as findDrill,
  drillCardMei,
  drillItems,
  isTopic,
  itemPitches,
  midiAnswers,
  playDrill,
  seededRandom,
  type Drill,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { developmentTools } from '@/shared/lib/development-tools'
import { GameBar } from '@/widgets/game-bar'
import { TopicSwitcher } from '@/widgets/topic-switcher'
import ChoiceBoard from './ChoiceBoard.vue'
import NoteBoard from './NoteBoard.vue'

const route = useRoute()
const router = useRouter()
const { drillResults, midi, notation, noteSound, preferences } = useAdapters()
const drill = findDrill(String(route.params.drill)) as Drill

// developer builds take a seed and a round length, so tests know the
// questions in advance
const dev = (name: string) =>
  developmentTools && route.query[name] ? Number(route.query[name]) : undefined
const seed = dev('seed')

// note drills move their notes at the speeds set in Settings
const seconds = (
  key: 'noteTravelSeconds' | 'noteWaitSeconds' | 'noteAnswerSeconds',
) => preferences.get(key) * 1000
const motion =
  drill.kind === 'notes'
    ? {
        travelMs: seconds('noteTravelSeconds'),
        waitMs: seconds('noteWaitSeconds'),
        answerMs: seconds('noteAnswerSeconds'),
        ownPace: preferences.get('ownPace'),
      }
    : undefined

const tick = ref(0)
const game = playDrill({
  drill,
  motion,
  // every drill takes Settings › Time to answer
  answerMs: seconds('noteAnswerSeconds'),
  random: seed === undefined ? Math.random : seededRandom(seed),
  weightMisses: preferences.get('weightMisses'),
  // engraving this drill's card staff starts Verovio before the clock does
  ready: notation.snippet(drillCardMei(drill.id)),
  results: drillResults,
  length: dev('length') ?? preferences.get('roundLength'),
  onChange: () => tick.value++,
  onFinished: (result) =>
    void router.replace({ name: 'results', params: { id: result.id } }),
})

// everything the boards read, recomputed on each game change
const state = computed(() => {
  void tick.value
  const round = game.round
  return {
    phase: game.phase,
    round,
    last: game.last,
    streak: game.streak,
    secondsLeft: game.secondsLeft,
    answers: round ? [...round.answers] : [],
  }
})

const strip = computed(() => {
  const { round, answers } = state.value
  if (!round) return undefined
  return Array.from({ length: round.length }, (_, i) =>
    i < answers.length ? (answers[i]!.correct ? 'right' : 'wrong') : 'todo',
  ) as ('right' | 'wrong' | 'todo')[]
})
const question = computed(() => {
  const { round, answers, phase } = state.value
  if (!round) return undefined
  const n = phase === 'answered' ? answers.length : answers.length + 1
  return { n: Math.min(n, round.length), of: round.length }
})
const correct = computed(
  () => state.value.answers.filter((a) => a.correct).length,
)

const close = () => void router.push({ name: 'exercises' })

const sounds = preferences.get('noteSounds')
// every answer goes through here, so each one that counts sounds the item
// asked
function answer(given: string, exact = false) {
  const counted = game.answer(given, exact)
  if (counted && sounds) noteSound.play(itemPitches(drill.id, counted.item))
}

// the computer keyboard: letters for notes, 1–4 for choices
function onKey(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  if (e.key === 'Escape') return close()
  const q = state.value.round?.current()
  if (!q) return
  if (drill.kind === 'notes') {
    // the game decides whether a press counts
    const letter = e.key.toUpperCase()
    if ('CDEFGAB'.includes(letter) && letter.length === 1) answer(letter)
  } else if (state.value.phase === 'asking') {
    const choice = q.choices[Number(e.key) - 1]
    if (choice) answer(choice)
  }
}

// a connected MIDI keyboard answers note and chord drills, which name it in
// the game bar
const keyboard = ref<string>()
const named = () => {
  keyboard.value = midi.devices()[0]
}
onMounted(() => {
  window.addEventListener('keydown', onKey)
  if (sounds && drill.kind !== 'keys')
    noteSound
      .load(drillItems(drill.id).map((item) => itemPitches(drill.id, item)))
      .catch((error) => {
        // the drill goes on without sound
        console.warn('Could not load the piano', error)
      })
  if (drill.kind === 'keys' || !midi.supported || !preferences.get('useMidi'))
    return
  const listen = midiAnswers(drill.kind, answer)
  midi
    .start((event) => {
      named()
      listen(event)
    })
    .then(named)
    .catch(() => {
      // MIDI permission refused: the buttons and the piano still answer
    })
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  midi.stop()
  game.stop()
})
</script>

<template>
  <div
    class="mx-auto flex h-full max-w-[1116px] flex-col"
    :data-phase="state.phase"
  >
    <GameBar
      :title="drill.title"
      :tally="drill.kind === 'notes' || !question ? correct : undefined"
      :subtitle="drill.subtitle"
      :question="question"
      :strip="strip"
      :midi="keyboard"
      :timer="
        state.phase === 'loading' || game.seconds === undefined
          ? undefined
          : {
              secondsLeft: state.secondsLeft,
              total: game.seconds,
              frozen: state.phase !== 'asking',
            }
      "
      class="shrink-0"
      @close="close"
    >
      <template v-if="isTopic(drill.id)" #title>
        <TopicSwitcher :topic="drill.id" mode="play">{{
          drill.title
        }}</TopicSwitcher>
      </template>
    </GameBar>

    <NoteBoard
      v-if="drill.kind === 'notes' && state.round"
      :drill="drill"
      :round="state.round"
      :phase="state.phase"
      :last="state.last"
      :streak="state.streak"
      :row="game.row"
      :own-pace="!!motion?.ownPace"
      :midi="keyboard"
      :midi-supported="midi.supported"
      class="mt-3 min-h-0 flex-1 @rail/shell:mt-4"
      @answer="answer"
    />
    <ChoiceBoard
      v-else-if="state.round"
      :midi="keyboard"
      :drill="drill"
      :round="state.round"
      :phase="state.phase"
      :last="state.last"
      :correct="correct"
      class="mt-3 min-h-0 flex-1 pb-2"
      @answer="answer"
    />
  </div>
</template>
