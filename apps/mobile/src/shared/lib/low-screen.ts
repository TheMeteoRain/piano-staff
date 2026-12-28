import { onUnmounted, ref } from 'nativescript-vue'
import { Application, Screen } from '@nativescript/core'

/** Under this height (points) a screen on its side is low. */
const LOW = 500

/** Whether a phone is held sideways, kept current: drills put the staff
 * beside the answers. */
export function useLowScreen() {
  const { widthDIPs, heightDIPs } = Screen.mainScreen
  const phone = Math.min(widthDIPs, heightDIPs) <= LOW
  const low = ref(false)
  const update = () =>
    (low.value = phone && Application.orientation() === 'landscape')
  update()
  Application.on(Application.orientationChangedEvent, update)
  onUnmounted(() =>
    Application.off(Application.orientationChangedEvent, update),
  )
  return low
}
