<script setup lang="ts">
// A drill, full screen over the tabs: the game bar over the note board
// (note drills) or the choice board (keys and chords).
// Answers come from the letter buttons, the on-screen piano and a MIDI
// keyboard (notes and chords); with Note sounds on, each answer that counts
// sounds the item asked. When the round is over its result is stored and
// the results page replaces this one; back goes to Exercises.
import { Application } from '@nativescript/core'
import { computed, onUnmounted, ref, watch } from 'nativescript-vue'
import {
  drill as findDrill,
  isTopic,
  drillCardMei,
  itemPitches,
  midiAnswers,
  playDrill,
  seededRandom,
  type Drill,
} from '@piano-staff/core'
import { DrillSettings } from '@/features/drill-settings'
import { useAdapters } from '@/shared/adapters'
import { launchNumber } from '@/shared/lib/launch-arguments'
import { useMidiKeyboard } from '@/shared/lib/midi-keyboard'
import { fullScreen, goBack, openPage, taskIn } from '@/shared/lib/navigation'
import { usePreference } from '@/shared/lib/preferences'
import { GameBar } from '@/widgets/game-bar'
import { TopicSwitcher } from '@/widgets/topic-switcher'
import ChoiceBoard from './ChoiceBoard.vue'
import NoteBoard from './NoteBoard.vue'

const props = defineProps<{ drill: string }>()
function onShown() {
  fullScreen.value = true
  taskIn.value = 'exercises'
}
const { drillResults, thumbnails, noteSound, preferences } = useAdapters()
// tests may give a question more time, so a slow device never answers for them
const seconds = launchNumber('seconds')
const drill = findDrill(props.drill) as Drill
const seed = launchNumber('seed')
// note drills move their notes at the speeds set in Settings
const ms = (key: 'noteTravelSeconds' | 'noteWaitSeconds') =>
  preferences.get(key) * 1000
const speeds = () => {
  // every drill takes Settings › Time to answer
  const answerMs = (seconds ?? preferences.get('noteAnswerSeconds')) * 1000
  return {
    answerMs,
    motion:
      drill.kind === 'notes'
        ? {
            travelMs: ms('noteTravelSeconds'),
            waitMs: ms('noteWaitSeconds'),
            answerMs,
            ownPace: preferences.get('ownPace'),
          }
        : undefined,
  }
}
const ownPace = usePreference('ownPace')
const sounds = usePreference('noteSounds')

const tick = ref(0)
const game = playDrill({
  drill,
  ...speeds(),
  random: seed === undefined ? Math.random : seededRandom(seed),
  weightMisses: preferences.get('weightMisses'),
  // engraving this drill's card staff starts the score WebView first
  ready: thumbnails.snippet(drillCardMei(drill.id), 100),
  results: drillResults,
  length: launchNumber('length') ?? preferences.get('roundLength'),
  onChange: () => tick.value++,
  onFinished: (result) =>
    openPage('results', 'exercises', {
      props: { id: result.id },
      passing: true,
    }),
})

// the round waits while its settings (the cog) are open or the app is in the
// background
const settings = ref(false)
const away = ref(false)
watch(
  () => settings.value || away.value,
  (waits) => (waits ? game.pause() : game.resume(speeds())),
)
const leave = () => void (away.value = true)
const comeBack = () => void (away.value = false)
Application.on(Application.suspendEvent, leave)
Application.on(Application.resumeEvent, comeBack)
onUnmounted(() => {
  Application.off(Application.suspendEvent, leave)
  Application.off(Application.resumeEvent, comeBack)
  game.stop()
})

watch(
  sounds,
  (on) => {
    if (!on || drill.kind === 'keys') return
    noteSound.load().catch((error) => {
      // the drill goes on without sound
      console.warn('Could not load the piano', error)
    })
  },
  { immediate: true },
)
// every answer goes through here, so each one that counts sounds the item
// asked
function answer(given: string, exact = false) {
  const counted = game.answer(given, exact)
  if (counted && sounds.value) noteSound.play(itemPitches(drill.id, counted.item))
}

// a connected MIDI keyboard answers note and chord drills
const { name: keyboard } = useMidiKeyboard(
  drill.kind === 'keys' ? undefined : midiAnswers(drill.kind, answer),
)

const state = computed(() => {
  void tick.value
  const round = game.round
  return {
    phase: game.phase,
    round,
    last: game.last,
    streak: game.streak,
    secondsLeft: Math.ceil(game.secondsLeft),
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

const close = () => goBack('exercises')
</script>

<template>
  <Page actionBarHidden="true" @navigatedTo="onShown" @navigatedFrom="taskIn = undefined">
    <GridLayout rows="auto, *" class="game">
      <GameBar
        row="0"
        :title="drill.title"
        :subtitle="drill.subtitle"
        :tally="correct"
        :question="question"
        :strip="strip"
        :timer="
          state.phase === 'loading' || game.seconds === undefined
            ? undefined
            : {
                secondsLeft: state.secondsLeft,
                total: game.seconds,
                frozen: state.phase !== 'asking',
              }
        "
        settings
        @close="close"
        @settings="settings = true"
      >
        <!-- a staff topic's title switches topic or mode -->
        <template v-if="isTopic(drill.id)" #title>
          <TopicSwitcher
            :topic="drill.id"
            mode="play"
            :text="drill.title"
            titleClass="game-bar-name"
          />
        </template>
      </GameBar>
      <NoteBoard
        v-if="drill.kind === 'notes' && state.round"
        row="1"
        :drill="drill"
        :round="state.round"
        :phase="state.phase"
        :last="state.last"
        :streak="state.streak"
        :moving="game.row"
        :ownPace="ownPace"
        :midi="keyboard"
        @answer="answer"
      />
      <ChoiceBoard
        v-else-if="state.round"
        row="1"
        :drill="drill"
        :round="state.round"
        :phase="state.phase"
        :last="state.last"
        :correct="correct"
        :midi="keyboard"
        @answer="answer"
      />
      <DrillSettings v-model:open="settings" :kind="drill.kind" />
    </GridLayout>
  </Page>
</template>

<style>
.game {
  padding-bottom: 16;
}
</style>
