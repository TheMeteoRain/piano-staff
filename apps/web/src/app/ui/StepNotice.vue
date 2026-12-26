<script setup lang="ts">
// A step of First steps was completed (FEATURES.md › First steps): a short
// message, never during the task itself. It waits until the
// learner is out of the score, editor, round or deck, and until no dialog is
// open, no pieces are being chosen and no Undo is offered; several steps make
// one message. What completes a step and has a message of its own ("Minuet in
// G moved to Done") shows the step's alone the first time, in its place, in
// a score too. Steps done
// before the app knew of any are noted without one, and so is every step
// while First steps is hidden.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import {
  completedSteps,
  firstSteps,
  firstStepsDone,
  keepFirstSteps,
  type FirstStep,
} from '@piano-staff/core'
import { useCollections } from '@/features/collections'
import { StageToast, useStageToast } from '@/features/move-stage'
import { useAdapters } from '@/shared/adapters'
import { libraryChanges } from '@/shared/lib/library-changes'
import { tried } from '@/shared/lib/tried'
import { Notice } from '@/shared/ui/notice'

// long enough for the page left behind to save its last practice time
const SETTLE_MS = 1000

const { account, midi, scores, practice, drillResults, collections, preferences } =
  useAdapters()
const route = useRoute()
const undo = useStageToast()
const { list } = useCollections()
const user = ref(account?.user())
onBeforeUnmount(account?.watch((now) => (user.value = now)) ?? (() => {}))
const notice = ref<ReturnType<typeof completedSteps>>()
// a round's results come after the round; the settings are a step themselves
const inSettings = computed(() => route.path.startsWith('/settings'))
const busy = computed(
  () =>
    inSettings.value ||
    (route.meta.fullscreen === true && route.name !== 'results'),
)

async function steps() {
  const [pieces, records, results, all] = await Promise.all([
    scores.list(),
    practice.list(),
    drillResults.list(),
    collections.list(),
  ])
  return firstSteps(
    {
      pieces,
      records,
      results,
      collections: all,
      settings: tried.has('settings'),
      midi: midi.supported ? tried.has('midi') : undefined,
      signedIn: account && !!account.user(),
    },
    firstStepsDone(preferences),
  )
}

let checking: ReturnType<typeof setTimeout> | undefined
function checkSoon() {
  clearTimeout(checking)
  checking = setTimeout(() => void check(), SETTLE_MS)
}
const interrupts = () =>
  undo.value || document.querySelector('[role=dialog], [role=alertdialog], [role=toolbar]')

// a step's message in place of the one about the same thing
const deciding = ref(false)
// minutes and days played wait until the learner is out of the score
const PLAYED = /^(play|practise|week)/
watch(
  undo,
  async (now) => {
    if (!now || !preferences.get('firstSteps')) return
    deciding.value = true
    try {
      const before = firstStepsDone(preferences)
      const told = (await steps()).map((g) => {
        const only = (all: FirstStep[]) =>
          all.map((s) => ({
            ...s,
            done: before.includes(s.id) || (s.done && !PLAYED.test(s.id)),
          }))
        return { ...g, basics: only(g.basics), optional: only(g.optional) }
      })
      const done = completedSteps(told, before)
      if (!done || undo.value !== now) return
      keepFirstSteps(preferences, told)
      undo.value = undefined
      notice.value = done
    } finally {
      deciding.value = false
    }
  },
  { flush: 'sync' },
)

async function check() {
  if (busy.value) return
  if (interrupts()) return checkSoon()
  const now = await steps()
  // the learner may have gone on meanwhile
  if (busy.value) return
  if (interrupts()) return checkSoon()
  const done = completedSteps(now, firstStepsDone(preferences))
  if (!done) return
  keepFirstSteps(preferences, now)
  if (preferences.get('firstSteps')) notice.value = done
}

onMounted(async () => {
  if (!preferences.get('firstStepsDone'))
    keepFirstSteps(preferences, await steps())
  watch(inSettings, (now) => now && tried.add('settings'), { immediate: true })
  watch([() => route.fullPath, libraryChanges, list, user], checkSoon, {
    immediate: true,
  })
})
watch(busy, () => (notice.value = undefined))
onBeforeUnmount(() => clearTimeout(checking))
</script>

<template>
  <StageToast :wait="deciding" />
  <Notice
    data-testid="step-notice"
    :message="notice?.message"
    :ms="6000"
    @over="notice = undefined"
  >
    <RouterLink
      :to="{ name: 'profile', query: { steps: notice?.group } }"
      @click="notice = undefined">See steps</RouterLink>
  </Notice>
</template>
