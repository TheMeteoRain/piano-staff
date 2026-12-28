import { onBeforeUnmount, onMounted, ref } from 'vue'

/** Shell width from which the icon rail replaces the phone tab bar (the
 * `rail` container size in style.css). */
export const RAIL_WIDTH = 700
/** Shell width from which the sidebar replaces the rail (`sidebar`). */
export const SIDEBAR_WIDTH = 1100

const LOW_SCREEN = '(orientation: landscape) and (max-height: 500px)'

/** Whether the screen is low and wide, as a phone held sideways (the `low`
 * variant in style.css), kept current. */
export function useLowScreen() {
  const query = window.matchMedia(LOW_SCREEN)
  const low = ref(query.matches)
  const update = () => (low.value = query.matches)
  onMounted(() => query.addEventListener('change', update))
  onBeforeUnmount(() => query.removeEventListener('change', update))
  return low
}

/** The app shell's width, kept current. For choices CSS cannot make, such
 * as a dialog or a bottom sheet; the layout itself uses container queries. */
export function useShellWidth() {
  // a page set up in the app's first render comes before the shell is in
  // the document; the shell spans the window, so it starts as wide
  const width = ref(
    document.getElementById('shell')?.clientWidth ??
      document.documentElement.clientWidth,
  )
  let observer: ResizeObserver | undefined
  onMounted(() => {
    const shell = document.getElementById('shell')
    if (!shell) return
    observer = new ResizeObserver(([entry]) => {
      width.value = entry!.contentRect.width
    })
    observer.observe(shell)
  })
  onBeforeUnmount(() => observer?.disconnect())
  return width
}
