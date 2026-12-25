import { ref } from 'nativescript-vue'
import type { TouchGestureEventData } from '@nativescript/core'

/** Whether a finger is down on a view: bind `onTouch` to its `@touch`. */
export function usePressed() {
  const pressed = ref(false)
  const onTouch = (e: TouchGestureEventData) => {
    if (e.action === 'down') pressed.value = true
    else if (e.action === 'up' || e.action === 'cancel') pressed.value = false
  }
  return { pressed, onTouch }
}
