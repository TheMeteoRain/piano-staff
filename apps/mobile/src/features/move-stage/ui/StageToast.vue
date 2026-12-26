<script setup lang="ts">
// A short message about something just done, placed once by the shell, over
// every page: "Minuet in G moved to Done" with Undo (also after adding pieces
// to a collection and after deleting) for 4 s, or a completed step of First
// steps with See steps for 6 s; held while a finger is on it so its action
// stays reachable; a sideways swipe takes it away sooner. Filled with the
// accent so it is noticed, at the top left. It comes in from the left and
// fades in over 300 ms. Screen readers hear it as it appears.
import { onBeforeUnmount, ref, watch } from 'nativescript-vue'
import {
  CoreTypes,
  Screen,
  type EventData,
  type TouchGestureEventData,
  type View,
} from '@nativescript/core'
import { safeArea } from '@/shared/lib/safe-area'
import { Icon } from '@/shared/ui/icon'
import { toastMs, useStageToast } from '../model/stage'

// a long message wraps, so Undo stays on the screen: less the toast's
// margins and padding (52), its icon (26) and Undo (64)
const TEXT_WIDTH = () =>
  Screen.mainScreen.widthDIPs - (toast.value?.seeSteps ? 176 : 142)

/** `wait`: it may give way to a step's message, so it holds back; `below`:
 * under the bar of an open score */
const props = defineProps<{ wait?: boolean; below?: boolean }>()
// clear of the status bar and the camera
function place() {
  const { top, left } = safeArea()
  return { marginTop: top + (props.below ? 72 : 8), marginLeft: left + (props.below ? 8 : 16) }
}
const toast = useStageToast()
const held = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

function arm() {
  clearTimeout(timer)
  if (toast.value && !held.value)
    timer = setTimeout(() => (toast.value = undefined), toastMs(toast.value.ms))
}
// a held toast taken away never hears the finger lift
watch(toast, () => (held.value = false))
watch([toast, held], arm, { immediate: true })
onBeforeUnmount(() => clearTimeout(timer))

function enter(e: EventData) {
  const view = e.object as View
  view.opacity = 0
  view.translateX = -16
  void view.animate({
    opacity: 1,
    translate: { x: 0, y: 0 },
    duration: 300,
    curve: CoreTypes.AnimationCurve.cubicBezier(0.2, 0.8, 0.2, 1),
  })
}
const SWIPED = 60
let from = 0
function onTouch(e: TouchGestureEventData) {
  const view = e.view
  // on the screen: the view itself moves with the finger
  const x = e.getX() + view.translateX
  if (e.action === 'down') {
    held.value = true
    from = x
    return
  }
  const dx = x - from
  if (e.action === 'move') {
    view.translateX = dx
    return
  }
  held.value = false
  const gone = e.action === 'up' && Math.abs(dx) >= SWIPED
  const key = toast.value?.key
  void view
    .animate({
      opacity: gone ? 0 : 1,
      translate: { x: gone ? dx * 3 : 0, y: 0 },
      duration: 200,
      curve: CoreTypes.AnimationCurve.easeOut,
    })
    .then(() => {
      if (gone && toast.value?.key === key) toast.value = undefined
    })
    // taken off the page on its way
    .catch(() => {})
}
</script>

<template>
  <GridLayout
    v-if="toast && !wait"
    :key="toast.key"
    columns="auto, auto, auto"
    rows="auto"
    class="stage-toast"
    :style="place()"
    accessible="true"
    accessibilityLiveRegion="1"
    :accessibilityLabel="toast.message"
    @loaded="enter"
    @touch="onTouch"
  >
    <Icon col="0" :name="toast.icon ?? 'folder-input'" :size="16" class="stage-toast-icon" />
    <Label
      col="1"
      :text="toast.message"
      textWrap="true"
      class="stage-toast-text"
      :style="{ maxWidth: TEXT_WIDTH() }"
    />
    <Label
      col="2"
      :text="toast.seeSteps ? 'See steps' : 'Undo'"
      class="stage-toast-undo"
      accessibilityRole="button"
      @tap="toast.seeSteps ? toast.seeSteps() : toast.undo?.()"
    />
  </GridLayout>
</template>

<style>
.stage-toast {
  min-height: 44;
  padding: 4 4 4 14;
  border-radius: 12;
  background-color: var(--accent);
  box-shadow: var(--elevation-raised);
  horizontal-align: left;
  vertical-align: top;
}
.stage-toast-icon {
  margin-right: 10;
  vertical-align: center;
  color: var(--on-accent);
}
.stage-toast-text {
  vertical-align: center;
  font-family: Figtree-SemiBold;
  font-size: 14;
  color: var(--on-accent);
}
.stage-toast-undo {
  height: 44;
  text-decoration: underline;
  padding: 0 12;
  vertical-align: center;
  font-family: Figtree-SemiBold;
  font-size: 14;
  color: var(--on-accent);
}
</style>
