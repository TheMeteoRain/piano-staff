// The piece picked in a browsing list: it shows in the player bar until it is
// closed, whatever the search and filters do to the list meanwhile. Its page
// can open beside the list, and its start can be listened to.
import { computed, ref, watch } from 'vue'
import { useListen } from '@/entities/music'
import type { BrowseItem } from './item'

export function useBrowse(from: {
  /** the pieces in the order they are stepped through */
  order: () => BrowseItem[]
  /** a piece by its id, also when the list no longer shows it */
  find: (id: string) => BrowseItem | undefined
}) {
  const listen = useListen()
  const id = ref<string>()
  const current = computed(() =>
    id.value === undefined ? undefined : from.find(id.value),
  )
  const pageOpen = ref(false)
  /** goes up when the list should bring the current piece into sight */
  const reveals = ref(0)
  const at = computed(() => from.order().findIndex((i) => i.id === id.value))

  function select(item: BrowseItem) {
    if (listen.now.value !== item.id) listen.stop()
    id.value = item.id
    reveals.value++
  }
  function close() {
    listen.stop()
    id.value = undefined
    pageOpen.value = false
  }
  const showPage = (on: boolean) => (pageOpen.value = on)
  function toggle(item: BrowseItem) {
    const playing = listen.now.value === item.id
    select(item)
    if (playing) listen.stop()
    else void listen.start(item.id, item.music)
  }
  const neighbour = (by: 1 | -1) =>
    at.value < 0 ? undefined : from.order()[at.value + by]
  /** To the piece before or after; while one is playing, that one plays. */
  function step(by: 1 | -1) {
    const next = neighbour(by)
    if (!next) return
    const playing = listen.now.value !== undefined
    select(next)
    if (playing) void listen.start(next.id, next.music)
  }
  // deleted, or no longer there
  watch(current, (item) => {
    if (!item && id.value !== undefined) close()
  })
  // another score of the same piece chosen while it plays
  watch(
    () => current.value?.music.key,
    () => {
      const item = current.value
      if (item && listen.now.value === item.id) void listen.start(item.id, item.music)
    },
  )

  return {
    listen,
    current,
    at,
    count: computed(() => from.order().length),
    pageOpen,
    showPage,
    reveals,
    select,
    close,
    toggle,
    step,
    neighbour,
  }
}
export type Browse = ReturnType<typeof useBrowse>
