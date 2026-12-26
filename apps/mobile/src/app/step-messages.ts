// A step of First steps was completed (FEATURES.md › First steps): a short
// message in the shell's one place for messages, never during the task
// itself. It waits until the learner is out of the score, round, deck,
// settings or choosing (`taskIn`), no sheet is open and no Undo is offered;
// several steps make one message. What completes a step and has a message of
// its own ("Minuet in G moved to Done") shows the step's alone the first
// time, in its place, in a score too. Steps done before the app knew of any
// are noted without one, and so is every step while First steps is hidden.
import { computed, onUnmounted, ref, watch } from 'nativescript-vue'
import {
  completedSteps,
  firstSteps,
  firstStepsDone,
  keepFirstSteps,
  type FirstStep,
  type FirstStepGroup,
} from '@piano-staff/core'
import { useCollections } from '@/features/collections'
import { useStageToast } from '@/features/move-stage'
import { useAdapters } from '@/shared/adapters'
import { useAccountUser } from '@/shared/lib/account'
import { askedSteps, profileShown, tried } from '@/shared/lib/first-steps'
import { launchNumber } from '@/shared/lib/launch-arguments'
import { libraryChanges } from '@/shared/lib/library-changes'
import { modalsOpen } from '@/shared/lib/modal'
import {
  activeTab,
  backToRoot,
  fullScreen,
  openPage,
  taskIn,
} from '@/shared/lib/navigation'

// long enough for the page left behind to save its last practice time
const SETTLE_MS = 1000
const SHOWN_MS = 6000
// minutes and days played wait until the learner is out of the score
const PLAYED = /^(play|practise|week)/

/** Shows the messages; true while a message just offered may give way to a
 * step's. */
export function useStepMessages() {
  const deciding = ref(false)

  const { account, midi, scores, practice, drillResults, collections, preferences } =
    useAdapters()
  const user = useAccountUser()
  const toast = useStageToast()
  // tests of other messages leave these out
  const wanted = () =>
    preferences.get('firstSteps') && launchNumber('steps') !== 0
  const { list } = useCollections()
  const busy = computed(() => taskIn.value === activeTab.value)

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
        signedIn: !!account.user(),
      },
      firstStepsDone(preferences),
    )
  }

  function see(group: FirstStepGroup['id']) {
    toast.value = undefined
    askedSteps.value = group
    // what is open in another tab closes, as its tab bar comes back
    if (fullScreen.value && activeTab.value !== 'library')
      backToRoot(activeTab.value)
    fullScreen.value = false
    activeTab.value = 'library'
    if (!profileShown.value) openPage('profile', 'library')
  }
  let shown = 0
  const show = (done: NonNullable<ReturnType<typeof completedSteps>>) =>
    (toast.value = {
      message: done.message,
      icon: 'check',
      key: --shown,
      ms: SHOWN_MS,
      seeSteps: () => see(done.group),
    })

  let checking: ReturnType<typeof setTimeout> | undefined
  function checkSoon() {
    clearTimeout(checking)
    checking = setTimeout(() => void check(), SETTLE_MS)
  }
  const interrupts = () => toast.value || modalsOpen.value > 0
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
    if (wanted()) show(done)
  }

  // a step's message in place of the one about the same thing
  watch(
    toast,
    async (now) => {
      if (!now || now.seeSteps || !wanted()) return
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
        if (!done || toast.value !== now) return
        keepFirstSteps(preferences, told)
        show(done)
      } finally {
        deciding.value = false
      }
    },
    { flush: 'sync' },
  )

  async function begin() {
    if (!preferences.get('firstStepsDone'))
      keepFirstSteps(preferences, await steps())
    watch(
      [activeTab, taskIn, libraryChanges, list, () => tried.size, user],
      checkSoon,
      { immediate: true },
    )
  }
  void begin().catch((error: unknown) =>
    console.warn('Could not look at the first steps', error),
  )
  // going into a score takes a step's message away
  watch(busy, (on) => on && toast.value?.seeSteps && (toast.value = undefined))
  onUnmounted(() => clearTimeout(checking))
  return deciding
}
