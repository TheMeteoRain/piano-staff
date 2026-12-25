import { onScopeDispose, ref, watch, type Ref } from 'vue'

/** Whether a wait shows (DESIGN.md, Waiting): nothing for a wait under
 * `delay` ms, then at least `min` ms on screen once shown. */
export function useWaitShown(
  waiting: () => boolean,
  delay = 300,
  min = 500,
): Ref<boolean> {
  const shown = ref(false)
  let since = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  watch(
    waiting,
    (on) => {
      clearTimeout(timer)
      if (on && !shown.value)
        timer = setTimeout(() => {
          shown.value = true
          since = Date.now()
        }, delay)
      else if (!on && shown.value)
        timer = setTimeout(
          () => (shown.value = false),
          since + min - Date.now(),
        )
    },
    { immediate: true },
  )
  onScopeDispose(() => clearTimeout(timer))
  return shown
}
