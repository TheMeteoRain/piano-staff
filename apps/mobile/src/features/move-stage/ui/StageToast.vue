<script setup lang="ts">
// The toast after moving pieces between stages: "Minuet in G moved to Done"
// with Undo (also after adding pieces to a collection and after deleting),
// for 4 s, held while a finger is on it so Undo stays reachable. It rises 4pt
// and fades in over 150 ms. Screen readers hear it as it appears. The page
// places it.
import { onBeforeUnmount, watch } from 'nativescript-vue'
import {
  CoreTypes,
  Screen,
  type EventData,
  type TouchGestureEventData,
  type View,
} from '@nativescript/core'
import { Icon } from '@/shared/ui/icon'
import { TOAST_MS, toastPlaces, useStageToast } from '../model/stage'

// a long message wraps, so Undo stays on the screen: less the toast's
// margins and padding (52), its icon (26) and Undo (64)
const TEXT_WIDTH = Screen.mainScreen.widthDIPs - 142

const toast = useStageToast()
const { held } = toastPlaces
toastPlaces.count++
let timer: ReturnType<typeof setTimeout> | undefined

function arm() {
  clearTimeout(timer)
  if (toast.value && !held.value)
    timer = setTimeout(() => (toast.value = undefined), TOAST_MS)
}
// a held toast taken away never hears the finger lift
watch(toast, () => (held.value = false))
watch([toast, held], arm, { immediate: true })
onBeforeUnmount(() => {
  clearTimeout(timer)
  // it stays on the page this one gives way to
  if (--toastPlaces.count === 0) toast.value = undefined
})

function enter(e: EventData) {
  const view = e.object as View
  view.opacity = 0
  view.translateY = 4
  void view.animate({
    opacity: 1,
    translate: { x: 0, y: 0 },
    duration: 150,
    curve: CoreTypes.AnimationCurve.cubicBezier(0.2, 0.8, 0.2, 1),
  })
}
function onTouch(e: TouchGestureEventData) {
  if (e.action === 'down') held.value = true
  else if (e.action === 'up' || e.action === 'cancel') held.value = false
}
</script>

<template>
  <GridLayout
    v-if="toast"
    :key="toast.key"
    columns="auto, auto, auto"
    rows="auto"
    class="stage-toast"
    accessible="true"
    accessibilityLiveRegion="1"
    :accessibilityLabel="toast.message"
    @loaded="enter"
    @touch="onTouch"
  >
    <Icon col="0" :name="toast.icon ?? 'flag'" :size="16" class="stage-toast-icon" />
    <Label
      col="1"
      :text="toast.message"
      textWrap="true"
      class="stage-toast-text"
      :style="{ maxWidth: TEXT_WIDTH }"
    />
    <Label
      col="2"
      text="Undo"
      class="stage-toast-undo"
      accessibilityRole="button"
      @tap="toast.undo()"
    />
  </GridLayout>
</template>

<style>
.stage-toast {
  min-height: 44;
  padding: 4 4 4 14;
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-raised);
  horizontal-align: center;
  vertical-align: bottom;
}
.stage-toast-icon {
  margin-right: 10;
  vertical-align: center;
  color: var(--accent);
}
.stage-toast-text {
  vertical-align: center;
  font-family: Figtree-SemiBold;
  font-size: 14;
  color: var(--ink);
}
.stage-toast-undo {
  height: 44;
  padding: 0 12;
  vertical-align: center;
  font-family: Figtree-SemiBold;
  font-size: 14;
  color: var(--accent);
}
</style>
