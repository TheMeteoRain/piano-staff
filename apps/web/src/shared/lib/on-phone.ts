// Whether the on-phone views show (DESIGN.md › Choosing the layout in code,
// Two kinds of phone view): the app running on a phone means the shell's
// phone width and a touch screen as the main pointer. Developer › Device
// view can force either way in DEVELOPMENT_TOOLS builds.
import { computed, onScopeDispose, ref, type Ref } from 'vue'
import { developmentTools } from './development-tools'
import { RAIL_WIDTH, useShellWidth } from './shell'

export type DeviceView = 'auto' | 'phone' | 'desktop'

const KEY = 'dev:device-view'

/** Auto: phone width and a coarse main pointer. Phone: phone width on any
 * device. Desktop: never. */
export function showOnPhone(
  view: DeviceView,
  phoneWidth: boolean,
  coarse: boolean,
): boolean {
  if (view === 'desktop') return false
  return phoneWidth && (view === 'phone' || coarse)
}

function stored(): DeviceView {
  if (!developmentTools) return 'auto'
  try {
    const value = localStorage.getItem(KEY)
    return value === 'phone' || value === 'desktop' ? value : 'auto'
  } catch {
    return 'auto'
  }
}

const view = ref<DeviceView>(stored())

/** Developer › Device view, kept in this browser; Auto in other builds. */
export const deviceView = computed<DeviceView>({
  get: () => view.value,
  set(next) {
    if (!developmentTools) return
    view.value = next
    try {
      localStorage.setItem(KEY, next)
    } catch {
      // storage refused: the choice lasts until the page reloads
    }
  },
})

function useCoarsePointer(): Ref<boolean> {
  const query = matchMedia('(pointer: coarse)')
  const coarse = ref(query.matches)
  const changed = (e: MediaQueryListEvent) => (coarse.value = e.matches)
  query.addEventListener('change', changed)
  onScopeDispose(() => query.removeEventListener('change', changed))
  return coarse
}

/** Whether this screen shows its on-phone view, kept current. */
export function useOnPhone() {
  const width = useShellWidth()
  const coarse = useCoarsePointer()
  return computed(() =>
    showOnPhone(view.value, width.value < RAIL_WIDTH, coarse.value),
  )
}
